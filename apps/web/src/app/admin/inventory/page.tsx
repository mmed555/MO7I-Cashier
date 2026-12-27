"use client";

import { useEffect, useState } from "react";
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
  total_financial_loss: number;
  total_units_lost: number;
};

export default function InventoryDashboardPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustType, setAdjustType] = useState<"in" | "out" | "adjust">("in");
  const [adjustWarehouse, setAdjustWarehouse] = useState("");
  const [adjustProduct, setAdjustProduct] = useState("");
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
    total_financial_loss: 0,
    total_units_lost: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [whRes, alertRes, wasteRes, prodRes] = await Promise.all([
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/alerts/low-stock`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/waste/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/products`, { headers: getAuthHeaders() }),
      ]);
      const whJson = await whRes.json().catch(() => null);
      const alertJson = await alertRes.json().catch(() => null);
      const wasteJson = await wasteRes.json().catch(() => null);
      const prodJson = await prodRes.json().catch(() => null);

      if (whJson?.status === "success" && Array.isArray(whJson.data)) {
        setWarehouses(whJson.data);
        if (!adjustWarehouse && whJson.data.length > 0) {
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
          total_financial_loss: Number(wasteJson.data.total_financial_loss ?? 0),
          total_units_lost: Number(wasteJson.data.total_units_lost ?? 0),
        });
      }

      const prodRows = prodJson?.data?.data || prodJson?.data || [];
      if (Array.isArray(prodRows)) {
        setProducts(prodRows);
        if (!adjustProduct && prodRows.length > 0) {
          setAdjustProduct(String(prodRows[0].id));
        }
      }
    } catch {
      setWarehouses([]);
      setShortages([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const totalUnits = warehouses.reduce(
    (sum, wh) => sum + Number(wh.total_stock ?? 0),
    0,
  );
  const activeWarehouses = warehouses.filter((wh) => wh.status !== "inactive" && wh.status !== "archived").length;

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
      setFeedbackMsg(
        json?.message ||
          `تم تسجيل إذن (${adjustType === "in" ? "إضافة" : adjustType === "out" ? "صرف" : "تسوية"}) كمية ${formatArNumber(qty)} وحدة بنجاح.`,
      );
      await loadDashboard();
      setTimeout(() => setFeedbackMsg(""), 5000);
    } catch (err: any) {
      setAdjustError(err?.message || "حدث خطأ أثناء تنفيذ التسوية المخزنية");
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg("")} className="text-[#0A3A2C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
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
            className="flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <RefreshCw className={`w-4 h-4 text-text-muted ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdjustError("");
              setIsAdjustModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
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
            color: "text-blue-600 bg-blue-50",
          },
          {
            title: "التحويلات المخزنية",
            desc: "أذونات النقل والشحن",
            href: "/admin/inventory/transfers",
            icon: ArrowRightLeft,
            badge: "إدارة",
            color: "text-amber-600 bg-amber-50",
          },
          {
            title: "الجرد الفعلي والمطابقة",
            desc: "جرد موجه وأعمى",
            href: "/admin/inventory/audits",
            icon: FileCheck2,
            badge: "تسوية",
            color: "text-primary bg-[#ECFDF5]",
          },
          {
            title: "التالف والهوالك",
            desc: "تسجيل الخسائر والإعدام",
            href: "/admin/inventory/waste",
            icon: AlertTriangle,
            badge: currencySymbol,
            color: "text-red-600 bg-red-50",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="bg-white p-4 rounded-2xl border border-border shadow-sm hover:border-primary/50 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`p-2.5 rounded-xl ${item.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                {item.badge === null ? (
                  <Skeleton className="h-5 w-12 rounded-full" />
                ) : (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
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
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">إجمالي الرصيد المخزني الفعلي</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="text-2xl font-black text-foreground">
                {formatArNumber(totalUnits)} وحدة
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-primary font-semibold mt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>في {formatArNumber(activeWarehouses)} مستودع نشط</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تنبيهات نواقص المخزون</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <p className={`text-2xl font-black ${shortages.length ? "text-red-600" : "text-foreground"}`}>
                {formatArNumber(shortages.length)} صنف
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            {shortages.length ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span className="text-red-600">أقل من حد إعادة الطلب الأدنى</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                <span>لا توجد نواقص حالياً</span>
              </>
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">المستودعات المسجّلة</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-black text-amber-600">{formatArNumber(warehouses.length)}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold mt-1">
            <Clock className="w-3.5 h-3.5" />
            <span>من بيانات المتجر الحالي</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تكلفة التالف والهالك</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="text-2xl font-black text-foreground">
                {formatArNumber(wasteStats.total_financial_loss)} {currencySymbol}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            <TrendingDown className="w-3.5 h-3.5 text-red-500" />
            <span>
              {wasteStats.total_records > 0
                ? `${formatArNumber(wasteStats.total_records)} محاضر (${formatArNumber(wasteStats.total_units_lost)} وحدة)`
                : "لا سجلات هالك مسجلة"}
            </span>
          </div>
        </div>
      </div>

      <div data-tour="inventory-table" className="bg-white rounded-2xl border border-border shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-red-50 text-red-600 rounded-xl">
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
            className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
          >
            <span>فتح كتالوج المنتجات</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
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
                    <tr key={idx} className="hover:bg-gray-50/50">
                      <td className="py-2.5 px-3 font-bold text-foreground">
                        {name}
                        {barcode ? (
                          <span className="block text-[10px] text-text-muted font-mono">
                            {barcode}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-text-muted">{warehouse}</td>
                      <td className="py-2.5 px-3 text-center font-black text-red-600">
                        {formatArNumber(current)} وحدة
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-foreground">
                        {formatArNumber(min)} وحدة
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-red-600">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-white rounded-2xl border border-border shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-foreground">إذن مخزني يدوي</h3>
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-text-muted hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adjustError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{adjustError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">نوع الإذن *</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as "in" | "out" | "adjust")}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold"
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
                onChange={(e) => setAdjustWarehouse(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold"
              >
                <option value="">اختر المستودع</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={String(wh.id)}>
                    {wh.code ? `${wh.code} | ` : ""}{wh.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">المنتج *</label>
              <select
                required
                value={adjustProduct}
                onChange={(e) => setAdjustProduct(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold"
              >
                <option value="">اختر المنتج</option>
                {products.map((prod) => (
                  <option key={prod.id} value={String(prod.id)}>
                    {prod.name} {prod.barcode ? `(${prod.barcode})` : ""}
                  </option>
                ))}
              </select>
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
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">ملاحظات</label>
              <textarea
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="سبب الإضافة / الصرف / التسوية..."
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold min-h-20"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="flex-1 bg-gray-100 text-foreground py-2.5 rounded-xl text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="flex-1 bg-primary text-white py-2.5 rounded-xl text-xs font-bold disabled:opacity-60"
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
