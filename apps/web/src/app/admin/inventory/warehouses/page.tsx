"use client";

import { useState, useEffect, useCallback } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import {
  Warehouse,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Phone,
  MapPin,
  User,
  Eye,
  X,
  AlertCircle,
} from "lucide-react";
import type { Warehouse as WarehouseType } from "@/lib/domain-types";

type StockModalItem = {
  id: number;
  quantity: number | string;
  reserved_quantity?: number | string;
  product?: {
    id: number;
    name: string;
    barcode?: string | null;
    unit?: string | null;
  };
};

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<WarehouseType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedWarehouseForStock, setSelectedWarehouseForStock] = useState<WarehouseType | null>(null);
  const [stockItems, setStockItems] = useState<StockModalItem[]>([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [safetyAlertMessage, setSafetyAlertMessage] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    code: "",
    address: "",
    phone: "",
    notes: "",
  });

  const fetchWarehouses = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/inventory/warehouses?search=${encodeURIComponent(search)}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success" && Array.isArray(data.data)) {
        setWarehouses(data.data as WarehouseType[]);
      } else {
        setWarehouses([]);
      }
    } catch (err) {
      console.error("Error fetching warehouses:", err);
      setWarehouses([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchWarehouses();
  }, [fetchWarehouses]);

  const handleOpenStockModal = async (wh: WarehouseType) => {
    setSelectedWarehouseForStock(wh);
    setStockItems([]);
    setStockLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${wh.id}/stock`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === "success" && Array.isArray(json.data)) {
        setStockItems(json.data);
      } else {
        setStockItems([]);
      }
    } catch {
      setStockItems([]);
    } finally {
      setStockLoading(false);
    }
  };

  const filteredWarehouses = warehouses.filter((wh) => {
    const matchesSearch =
      wh.name.toLowerCase().includes(search.toLowerCase()) ||
      wh.code.toLowerCase().includes(search.toLowerCase()) ||
      (wh.address && wh.address.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === "all" || wh.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    setCreateError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: formData.name.trim(),
          code: formData.code.trim() || undefined,
          address: formData.address.trim() || undefined,
          phone: formData.phone.trim() || undefined,
          notes: formData.notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إنشاء المستودع");
      }

      setIsCreateOpen(false);
      setFormData({ name: "", code: "", address: "", phone: "", notes: "" });
      setFeedbackMsg(json?.message || "تم إنشاء المستودع بنجاح");
      await fetchWarehouses();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      setCreateError(err?.message || "حدث خطأ أثناء حفظ المستودع");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Enforce safety rule: Cannot suspend or archive warehouse with positive stock
  const handleStatusToggle = async (wh: WarehouseType, targetStatus: "active" | "suspended" | "archived") => {
    if ((targetStatus === "suspended" || targetStatus === "archived") && Number(wh.total_stock ?? 0) > 0) {
      setSafetyAlertMessage(
        `قاعدة أمان المخازن: لا يمكن تحويل المخزن (${wh.name}) إلى حالة "${
          targetStatus === "suspended" ? "موقوف" : "مؤرشف"
        }" لوجود رصيد بضاعة فعلي (${formatArNumber(wh.total_stock ?? 0)} وحدة). يرجى تحويل أو تسوية الرصيد أولاً.`,
      );
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${wh.id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: targetStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        setSafetyAlertMessage(json?.message || "تعذر تحديث حالة المستودع");
        return;
      }
      setSafetyAlertMessage(null);
      setFeedbackMsg(json?.message || "تم تحديث حالة المستودع بنجاح");
      await fetchWarehouses();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch {
      setSafetyAlertMessage("حدث خطأ أثناء تحديث حالة المستودع");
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
          <button onClick={() => setFeedbackMsg(null)} className="text-[#0A3A2C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header with Navigation Breadcrumb */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">دليل المستودعات والفروع</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <span>إدارة المستودعات ومواقع التخزين</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            تعريف المستودعات الرئيسية والفرعية، ربط مسؤولي العهدة، ومراقبة الطاقة الاستيعابية
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-text-muted bg-gray-50 hover:bg-gray-100 transition-all border border-border"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>لوحة المؤشرات</span>
          </Link>
          <button
            onClick={() => {
              setCreateError(null);
              setIsCreateOpen(true);
            }}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة مستودع جديد</span>
          </button>
        </div>
      </div>

      {/* Safety Alert Banner */}
      {safetyAlertMessage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-2xl flex items-start justify-between gap-3 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-black text-amber-900">تنبيه حماية سلامة المخزون</h4>
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">{safetyAlertMessage}</p>
            </div>
          </div>
          <button
            onClick={() => setSafetyAlertMessage(null)}
            className="text-amber-700 hover:text-amber-950 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي المستودعات</p>
            <p className="text-2xl font-black text-foreground mt-1">{formatArNumber(warehouses.length)}</p>
            <span className="text-[11px] text-primary font-semibold">مواقع تخزين معتمدة</span>
          </div>
          <div className="p-3 bg-primary/10 text-primary rounded-xl">
            <Warehouse className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">المستودعات النشطة</p>
            <p className="text-2xl font-black text-primary mt-1">
              {formatArNumber(warehouses.filter((w) => w.status === "active").length)}
            </p>
            <span className="text-[11px] text-text-muted">متاحة للصرف والاستلام</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي رصيد البضائع</p>
            <p className="text-2xl font-black text-foreground mt-1">
              {formatArNumber(warehouses.reduce((acc, curr) => acc + Number(curr.total_stock ?? 0), 0))}
            </p>
            <span className="text-[11px] text-text-muted">قطعة موزعة بالمخازن</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">المخازن الموقوفة / المؤرشفة</p>
            <p className="text-2xl font-black text-amber-600 mt-1">
              {formatArNumber(warehouses.filter((w) => w.status !== "active").length)}
            </p>
            <span className="text-[11px] text-amber-600 font-semibold">رصيد بضائع صفري محمي</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="البحث باسم المستودع، الكود، أو العنوان..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">الحالة:</span>
          {["all", "active", "suspended", "archived"].map((statusKey) => (
            <button
              key={statusKey}
              onClick={() => setStatusFilter(statusKey)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === statusKey
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {statusKey === "all"
                ? "الكل"
                : statusKey === "active"
                ? "نشط"
                : statusKey === "suspended"
                ? "موقوف"
                : "مؤرشف"}
            </button>
          ))}
        </div>
      </div>

      {/* Warehouses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-border p-5 space-y-3">
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))
        ) : filteredWarehouses.length === 0 ? (
          <div className="col-span-full py-12 text-center text-text-muted">
            <Warehouse className="w-10 h-10 text-border mx-auto mb-2" />
            <p className="font-bold">لا توجد مستودعات مسجلة</p>
          </div>
        ) : (
        filteredWarehouses.map((wh) => (
          <div
            key={wh.id}
            className="bg-white rounded-2xl border border-border p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-black text-sm">
                    {wh.code}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground leading-tight">{wh.name}</h3>
                    <p className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>{wh.address || "لا يوجد عنوان مسجل"}</span>
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                    wh.status === "active"
                      ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                      : wh.status === "suspended"
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-gray-100 text-gray-700 border border-gray-200"
                  }`}
                >
                  {wh.status === "active" ? "نشط" : wh.status === "suspended" ? "موقوف" : "مؤرشف"}
                </span>
              </div>

              <div className="bg-gray-50 rounded-xl p-3 space-y-2 mb-4 border border-border/50 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-text-muted flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>أمين العهدة:</span>
                  </span>
                  <span className="font-bold text-foreground">{wh.keeper?.name || "غير محدد"}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-text-muted flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    <span>هاتف التواصل:</span>
                  </span>
                  <span className="font-medium text-foreground dir-ltr">{wh.phone || "—"}</span>
                </div>

                <div className="flex items-center justify-between border-t border-border/50 pt-2">
                  <span className="text-text-muted">رصيد الأصناف المسجل:</span>
                  <span className="font-black text-primary text-sm">
                    {formatArNumber(wh.total_stock ?? 0)} قطعة ({formatArNumber(wh.inventory_count ?? 0)} صنف)
                  </span>
                </div>
              </div>

              {wh.notes && (
                <p className="text-[11px] text-text-muted line-clamp-2 mb-4 italic bg-gray-50/50 p-2 rounded-lg">
                  &quot;{wh.notes}&quot;
                </p>
              )}
            </div>

            {/* Actions Bar */}
            <div className="flex items-center justify-between pt-3 border-t border-border gap-2">
              <button
                onClick={() => handleOpenStockModal(wh)}
                className="flex items-center gap-1.5 text-xs font-bold text-primary hover:text-primary/80 bg-primary/5 hover:bg-primary/10 px-3 py-1.5 rounded-lg transition-all"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>عرض الجرد</span>
              </button>

              <div className="flex items-center gap-1.5">
                {wh.status === "active" ? (
                  <button
                    onClick={() => handleStatusToggle(wh, "suspended")}
                    title="إيقاف المخزن (يشترط رصيد صفري)"
                    className="text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    إيقاف
                  </button>
                ) : (
                  <button
                    onClick={() => handleStatusToggle(wh, "active")}
                    className="text-[11px] font-semibold text-[#0A3A2C] bg-[#ECFDF5] hover:bg-[#DCFCE7] px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    تفعيل
                  </button>
                )}

                {wh.status !== "archived" && (
                  <button
                    onClick={() => handleStatusToggle(wh, "archived")}
                    title="أرشفة المخزن (يشترط رصيد صفري)"
                    className="text-[11px] font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    أرشفة
                  </button>
                )}
              </div>
            </div>
          </div>
        )))}
      </div>

      {/* Create Warehouse Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <Warehouse className="w-5 h-5 text-primary" />
                <span>تعريف مستودع أو مخزن جديد</span>
              </h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">اسم المستودع *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: المخزن الفرعي"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">كود المستودع</label>
                  <input
                    type="text"
                    placeholder="مثال: WH-002 (تلقائي عند الترك فارغاً)"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">العنوان والموقع</label>
                <input
                  type="text"
                  placeholder="المدينة، الحي، العنوان..."
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">هاتف المستودع</label>
                <input
                  type="text"
                  placeholder="رقم هاتف التواصل"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات تشغيلية</label>
                <textarea
                  rows={3}
                  placeholder="ملاحظات حول سعة المخزن أو شروط التخزين..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الحفظ..." : "حفظ المستودع"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Viewer Modal */}
      {selectedWarehouseForStock && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <Boxes className="w-5 h-5 text-primary" />
                  <span>أرصدة الأصناف المسجلة بالمخزن: {selectedWarehouseForStock.name}</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  كود المخزن: {selectedWarehouseForStock.code} | المسؤول:{" "}
                  {selectedWarehouseForStock.keeper?.name || "غير محدد"}
                </p>
              </div>
              <button
                onClick={() => setSelectedWarehouseForStock(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-gray-50 text-text-muted border-b border-border">
                    <th className="py-2.5 px-3 font-bold">الصنف</th>
                    <th className="py-2.5 px-3 font-bold">الباركود</th>
                    <th className="py-2.5 px-3 font-bold">الرصيد الكلي</th>
                    <th className="py-2.5 px-3 font-bold">المحجوز لتحويل</th>
                    <th className="py-2.5 px-3 font-bold">المتاح للصرف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {stockLoading ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-3">
                        <Skeleton className="h-8 w-full mb-2" />
                        <Skeleton className="h-8 w-full" />
                      </td>
                    </tr>
                  ) : stockItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-text-muted font-semibold">
                        لا توجد أرصدة مسجلة في هذا المستودع حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    stockItems.map((item) => {
                      const qty = Number(item.quantity ?? 0);
                      const reserved = Number(item.reserved_quantity ?? 0);
                      const available = Math.max(0, qty - reserved);
                      const unit = item.product?.unit || "وحدة";
                      return (
                        <tr key={item.id} className="hover:bg-gray-50/50">
                          <td className="py-2.5 px-3 font-bold text-foreground">
                            {item.product?.name || "صنف"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-text-muted">
                            {item.product?.barcode || "—"}
                          </td>
                          <td className="py-2.5 px-3 font-black text-foreground">
                            {formatArNumber(qty)} {unit}
                          </td>
                          <td className="py-2.5 px-3 text-amber-600 font-bold">
                            {formatArNumber(reserved)} {unit}
                          </td>
                          <td className="py-2.5 px-3 text-primary font-black">
                            {formatArNumber(available)} {unit}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-border flex justify-end mt-4">
              <button
                onClick={() => setSelectedWarehouseForStock(null)}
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
