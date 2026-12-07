"use client";

import { useState, useEffect, useCallback } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import {
  AlertTriangle,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  Trash2,
  Coins,
  Calendar,
  Eye,
  X,
  FileText,
  AlertCircle,
} from "lucide-react";
import type { DamagedGoods, Warehouse } from "@/lib/domain-types";

type ProductOption = {
  id: number;
  name: string;
  barcode?: string | null;
  unit?: string | null;
  price?: number | string | null;
  purchase_price?: number | string | null;
};

export default function WastePage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [wasteItems, setWasteItems] = useState<DamagedGoods[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<DamagedGoods | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    warehouse_id: "",
    product_id: "",
    quantity: "1",
    cost_value: "",
    reason: "damaged" as "damaged" | "expired" | "lost" | "other",
    notes: "",
  });

  const fetchReferenceData = useCallback(async () => {
    try {
      const [whRes, prodRes] = await Promise.all([
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/products`, { headers: getAuthHeaders() }),
      ]);
      const whJson = await whRes.json().catch(() => null);
      const prodJson = await prodRes.json().catch(() => null);

      const whList = whJson?.status === "success" && Array.isArray(whJson.data) ? (whJson.data as Warehouse[]) : [];
      setWarehouses(whList);

      const prodRows = prodJson?.data?.data || prodJson?.data || [];
      const prodList = Array.isArray(prodRows) ? (prodRows as ProductOption[]) : [];
      setProducts(prodList);

      setFormData((prev) => ({
        ...prev,
        warehouse_id: prev.warehouse_id || (whList[0] ? String(whList[0].id) : ""),
        product_id: prev.product_id || (prodList[0] ? String(prodList[0].id) : ""),
        cost_value:
          prev.cost_value ||
          (prodList[0] ? String(Number(prodList[0].purchase_price ?? prodList[0].price ?? 0)) : ""),
      }));
    } catch {
      // ignore reference load errors
    }
  }, []);

  const fetchWasteItems = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      let url = `${API_BASE}/inventory/waste`;
      if (reasonFilter !== "all") url += `?reason=${reasonFilter}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || data?.status === "error") {
        throw new Error(data?.message || "تعذر تحميل سجلات الهالك والتالف");
      }
      if (data.status === "success" && Array.isArray(data.data)) {
        setWasteItems(data.data as DamagedGoods[]);
      } else {
        setWasteItems([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "تعذر الاتصال بالخادم");
      setWasteItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [reasonFilter]);

  useEffect(() => {
    fetchReferenceData();
  }, [fetchReferenceData]);

  useEffect(() => {
    fetchWasteItems();
  }, [fetchWasteItems]);

  const filteredItems = wasteItems.filter((item) => {
    const matchesSearch =
      item.tracking_number.toLowerCase().includes(search.toLowerCase()) ||
      (item.product?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (item.warehouse?.name || "").toLowerCase().includes(search.toLowerCase());

    const matchesReason = reasonFilter === "all" || item.reason === reasonFilter;
    return matchesSearch && matchesReason;
  });

  const totalFinancialLoss = wasteItems.reduce((acc, curr) => acc + Number(curr.total_cost || 0), 0);
  const totalUnitsLost = wasteItems.reduce((acc, curr) => acc + Number(curr.quantity || 0), 0);

  const handleProductChange = (productId: string) => {
    const matched = products.find((p) => String(p.id) === productId);
    const defaultCost = matched ? Number(matched.purchase_price ?? matched.price ?? 0) : 0;
    setFormData((prev) => ({
      ...prev,
      product_id: productId,
      cost_value: defaultCost > 0 ? String(defaultCost) : prev.cost_value,
    }));
  };

  const handleRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!formData.warehouse_id || !formData.product_id) {
      setModalError("يرجى اختيار المستودع والصنف المتضرر");
      return;
    }

    const qty = parseFloat(formData.quantity);
    const cost = parseFloat(formData.cost_value || "0");
    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError("يرجى إدخال كمية تالفة صحيحة أكبر من الصفر");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          warehouse_id: Number(formData.warehouse_id),
          product_id: Number(formData.product_id),
          quantity: qty,
          cost_value: Number.isFinite(cost) && cost >= 0 ? cost : 0,
          reason: formData.reason,
          notes: formData.notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تسجيل محضر الهالك");
      }

      setIsRecordOpen(false);
      setFormData((prev) => ({
        ...prev,
        quantity: "1",
        notes: "",
      }));
      setFeedbackMsg(json?.message || "تم تسجيل البضاعة التالفة وخصم الكمية من المخزن بنجاح");
      await fetchWasteItems();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      setModalError(err?.message || "حدث خطأ أثناء تسجيل الهالك");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">التالف ومنتهي الصلاحية والهوالك</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <span>إدارة البضاعة التالفة والهوالك وخسائر المخزون</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إثبات المنتجات التالفة والمنتهية، خصمها المباشر من رصيد المستودع، وحساب الأثر المالي على تكلفة النشاط
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-text-muted bg-gray-50 hover:bg-gray-100 transition-all border border-border"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>المؤشرات</span>
          </Link>
          <button
            onClick={() => {
              setModalError(null);
              setIsRecordOpen(true);
            }}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-red-600/20 hover:bg-red-700 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>تسجيل بضاعة تالفة / هالكة</span>
          </button>
        </div>
      </div>

      {/* Banners */}
      {feedbackMsg && (
        <div className="bg-[#ECFDF5] border border-[#BBF7D0] text-[#0A3A2C] px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{feedbackMsg}</span>
          <button type="button" onClick={() => setFeedbackMsg(null)} className="hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي الخسارة المالية</p>
            <div className="text-2xl font-black text-red-600 mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-24" />
              ) : (
                `${formatArNumber(totalFinancialLoss)} ${currencySymbol}`
              )}
            </div>
            <span className="text-[11px] text-text-muted">تكلفة البضاعة المهدورة</span>
          </div>
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي الكميات الهالكة</p>
            <div className="text-2xl font-black text-foreground mt-1">
              {isLoading ? <Skeleton className="h-7 w-20" /> : `${formatArNumber(totalUnitsLost)} وحدة`}
            </div>
            <span className="text-[11px] text-text-muted">تم استبعادها من المخازن</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Trash2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">منتهي الصلاحية</p>
            <div className="text-2xl font-black text-purple-600 mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                `${formatArNumber(wasteItems.filter((w) => w.reason === "expired").length)} حالات`
              )}
            </div>
            <span className="text-[11px] text-purple-600 font-semibold">بسبب انقضاء التاريخ</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">كسر وتلف ميكانيكي</p>
            <div className="text-2xl font-black text-blue-600 mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                `${formatArNumber(wasteItems.filter((w) => w.reason === "damaged").length)} حالات`
              )}
            </div>
            <span className="text-[11px] text-blue-600 font-semibold">حوادث نقل وتخزين</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم المحضر، اسم الصنف، أو المستودع..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">السبب:</span>
          {["all", "damaged", "expired", "lost"].map((rs) => (
            <button
              key={rs}
              onClick={() => setReasonFilter(rs)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                reasonFilter === rs
                  ? "bg-red-600 text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {rs === "all"
                ? "الكل"
                : rs === "damaged"
                ? "تلف وكسر"
                : rs === "expired"
                ? "انتهاء صلاحية"
                : "فقد وعجز"}
            </button>
          ))}
        </div>
      </div>

      {/* Waste Items Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-3 px-4 font-bold">رقم محضر الهالك</th>
                <th className="py-3 px-4 font-bold">المستودع</th>
                <th className="py-3 px-4 font-bold">الصنف المتضرر</th>
                <th className="py-3 px-4 font-bold text-center">الكمية</th>
                <th className="py-3 px-4 font-bold">تكلفة الوحدة</th>
                <th className="py-3 px-4 font-bold">إجمالي الخسارة</th>
                <th className="py-3 px-4 font-bold">سبب الإتلاف</th>
                <th className="py-3 px-4 font-bold">حالة التخلص</th>
                <th className="py-3 px-4 font-bold text-center">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="py-3 px-4">
                      <Skeleton className="h-5 w-full rounded-md" />
                    </td>
                  </tr>
                ))
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted">
                    <AlertTriangle className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد سجلات هالك أو تالف مسجلة</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-foreground">
                      {item.tracking_number}
                      <span className="block text-[10px] text-text-muted font-sans">
                        {formatArDate(item.created_at)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground">{item.warehouse?.name || "—"}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground">{item.product?.name || "—"}</span>
                      <span className="block text-[10px] text-text-muted font-mono">
                        {item.product?.barcode || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-black text-red-600">
                      {formatArNumber(item.quantity)} {item.product?.unit || "وحدة"}
                    </td>
                    <td className="py-3 px-4 text-text-muted">
                      {formatArNumber(item.cost_value)} {currencySymbol}
                    </td>
                    <td className="py-3 px-4 font-black text-red-600 text-sm">
                      {formatArNumber(item.total_cost)} {currencySymbol}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                          item.reason === "expired"
                            ? "bg-purple-50 text-purple-700 border border-purple-200"
                            : item.reason === "damaged"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {item.reason === "expired"
                          ? "منتهي الصلاحية"
                          : item.reason === "damaged"
                          ? "تالف / مكسور"
                          : item.reason === "lost"
                          ? "مفقود"
                          : "أسباب أخرى"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          item.disposal_status === "disposed"
                            ? "bg-[#ECFDF5] text-[#0A3A2C]"
                            : item.disposal_status === "written_off"
                            ? "bg-gray-100 text-gray-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {item.disposal_status === "disposed"
                          ? "تم الإعدام"
                          : item.disposal_status === "written_off"
                          ? "شطب دفتري"
                          : "قيد المراجعة"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setSelectedItem(item)}
                        className="p-1.5 hover:bg-gray-100 rounded-lg text-text-muted hover:text-foreground transition-all"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Waste Modal */}
      {isRecordOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <span>إثبات بضاعة تالفة أو منتهية الصلاحية</span>
              </h3>
              <button
                onClick={() => {
                  setIsRecordOpen(false);
                  setModalError(null);
                }}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordSubmit} className="space-y-4">
              {modalError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع *</label>
                  <select
                    required
                    value={formData.warehouse_id}
                    onChange={(e) => setFormData({ ...formData, warehouse_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    {warehouses.length === 0 ? (
                      <option value="">لا توجد مستودعات مسجلة</option>
                    ) : (
                      warehouses.map((wh) => (
                        <option key={wh.id} value={String(wh.id)}>
                          {wh.code} | {wh.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">الصنف المتضرر *</label>
                  <select
                    required
                    value={formData.product_id}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    {products.length === 0 ? (
                      <option value="">لا توجد أصناف متاحة</option>
                    ) : (
                      products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">الكمية التالفة *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">تكلفة شراء الوحدة *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={formData.cost_value}
                    onChange={(e) => setFormData({ ...formData, cost_value: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">سبب الإتلاف *</label>
                  <select
                    value={formData.reason}
                    onChange={(e) => setFormData({ ...formData, reason: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="damaged">كسر وتلف مادي</option>
                    <option value="expired">انتهاء الصلاحية</option>
                    <option value="lost">فقد أو عجز جرد</option>
                    <option value="other">أسباب أخرى</option>
                  </select>
                </div>
              </div>

              <div className="bg-red-50 p-3 rounded-xl border border-red-200 flex items-center justify-between text-xs">
                <span className="text-red-800 font-medium">الخسارة المالية الإجمالية المقدرة:</span>
                <span className="font-black text-sm text-red-600">
                  {formatArNumber((parseFloat(formData.quantity) || 0) * (parseFloat(formData.cost_value) || 0))}{" "}
                  {currencySymbol}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">تفاصيل الواقعة أو الملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="رقم التشغيلة، سبب الكسر، اسم الموظف المسؤول..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setIsRecordOpen(false);
                    setModalError(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || warehouses.length === 0 || products.length === 0}
                  className="bg-red-600 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-red-600/20 hover:bg-red-700 transition-all disabled:opacity-50"
                >
                  {isSubmitting ? "جاري التسجيل..." : "تسجيل وخصم من المخزن"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <FileText className="w-5 h-5 text-red-600" />
                <span>محضر إتلاف بضاعة: {selectedItem.tracking_number}</span>
              </h3>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-gray-50 p-3 rounded-xl border border-border/50 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-text-muted">المستودع:</span>
                  <span className="font-bold text-foreground">{selectedItem.warehouse?.name || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">الصنف:</span>
                  <span className="font-bold text-foreground">{selectedItem.product?.name || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">الكمية التالفة:</span>
                  <span className="font-black text-red-600">
                    {formatArNumber(selectedItem.quantity)} {selectedItem.product?.unit || "وحدة"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">إجمالي التكلفة:</span>
                  <span className="font-black text-red-600">
                    {formatArNumber(selectedItem.total_cost)} {currencySymbol}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">المسؤول عن التسجيل:</span>
                  <span className="font-medium text-foreground">{selectedItem.recorder?.name || "—"}</span>
                </div>
              </div>

              {selectedItem.notes && (
                <div className="p-3 bg-gray-50 rounded-xl border border-border/50">
                  <span className="font-bold text-foreground block mb-1">الملاحظات:</span>
                  <p className="text-text-muted">{selectedItem.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex justify-end mt-4">
              <button
                onClick={() => setSelectedItem(null)}
                className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
