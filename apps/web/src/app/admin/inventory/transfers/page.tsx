"use client";

import { useState, useEffect, useCallback } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import {
  ArrowRightLeft,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  X,
  Truck,
  ArrowDownLeft,
  Check,
  AlertCircle,
} from "lucide-react";
import type { Warehouse, WarehouseTransfer } from "@/lib/domain-types";

type ProductOption = {
  id: number;
  name: string;
  barcode?: string | null;
  unit?: string | null;
};

export default function TransfersPage() {
  const [transfers, setTransfers] = useState<WarehouseTransfer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedTransfer, setSelectedTransfer] = useState<WarehouseTransfer | null>(null);
  const [isNewTransferOpen, setIsNewTransferOpen] = useState(false);

  const [newFromWarehouse, setNewFromWarehouse] = useState("");
  const [newToWarehouse, setNewToWarehouse] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [transferQuantity, setTransferQuantity] = useState("1");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchReferenceData = useCallback(async () => {
    try {
      const [whRes, prodRes] = await Promise.all([
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/products`, { headers: getAuthHeaders() }),
      ]);
      const whJson = await whRes.json().catch(() => null);
      const prodJson = await prodRes.json().catch(() => null);

      if (whJson?.status === "success" && Array.isArray(whJson.data)) {
        const whList = whJson.data as Warehouse[];
        setWarehouses(whList);
        if (!newFromWarehouse && whList.length > 0) {
          setNewFromWarehouse(String(whList[0].id));
        }
        if (!newToWarehouse && whList.length > 1) {
          setNewToWarehouse(String(whList[1].id));
        }
      }
      const prodRows = prodJson?.data?.data || prodJson?.data || [];
      if (Array.isArray(prodRows)) {
        setProducts(prodRows);
        if (!selectedProduct && prodRows.length > 0) {
          setSelectedProduct(String(prodRows[0].id));
        }
      }
    } catch {
      // ignore
    }
  }, [newFromWarehouse, newToWarehouse, selectedProduct]);

  const fetchTransfers = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/inventory/transfers`;
      if (statusFilter !== "all") url += `?status=${statusFilter}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success" && Array.isArray(data.data)) {
        setTransfers(data.data as WarehouseTransfer[]);
      } else {
        setTransfers([]);
      }
    } catch (err) {
      console.error("Error fetching transfers:", err);
      setTransfers([]);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchReferenceData();
  }, [fetchReferenceData]);

  useEffect(() => {
    fetchTransfers();
  }, [fetchTransfers]);

  const filteredTransfers = transfers.filter((tr) => {
    const matchesSearch =
      tr.transfer_number.toLowerCase().includes(search.toLowerCase()) ||
      (tr.fromWarehouse?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (tr.toWarehouse?.name || "").toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "all" || tr.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAction = async (id: number, action: "approve" | "receive" | "reject") => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers/${id}/${action}`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: action === "reject" ? JSON.stringify({}) : undefined,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تنفيذ العملية على التحويل");
      }

      if (selectedTransfer?.id === id && json?.data) {
        setSelectedTransfer(json.data as WarehouseTransfer);
      }
      setFeedbackMsg(json?.message || "تم تحديث حالة التحويل بنجاح");
      await fetchTransfers();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || "حدث خطأ أثناء تنفيذ العملية");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!newFromWarehouse || !newToWarehouse) {
      setModalError("يرجى اختيار المستودع المصدر والمستودع الوجهة");
      return;
    }
    if (newFromWarehouse === newToWarehouse) {
      setModalError("لا يمكن التحويل من وإلى نفس المستودع.");
      return;
    }
    if (!selectedProduct) {
      setModalError("يرجى اختيار الصنف المطلوب تحويله");
      return;
    }
    const qty = parseFloat(transferQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError("يرجى إدخال كمية صحيحة أكبر من الصفر");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_warehouse_id: Number(newFromWarehouse),
          to_warehouse_id: Number(newToWarehouse),
          notes: newNotes.trim() || undefined,
          items: [
            {
              product_id: Number(selectedProduct),
              quantity: qty,
            },
          ],
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إنشاء طلب التحويل");
      }

      setIsNewTransferOpen(false);
      setNewNotes("");
      setFeedbackMsg(json?.message || "تم إنشاء طلب التحويل بنجاح");
      await fetchTransfers();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      setModalError(err?.message || "حدث خطأ أثناء إنشاء التحويل");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with Navigation */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">التحويلات بين الفروع والمستودعات</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-primary" />
            <span>التحويلات المخزنية ومتابعة حركة الشحن</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إصدار أذونات التحويل، دورة الاعتماد المتعددة (طلب &larr; موافقة &larr; استلام)، وتحديث الأرصدة آلياً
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
            onClick={() => setIsNewTransferOpen(true)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إنشاء إذن تحويل جديد</span>
          </button>
        </div>
      </div>

      {/* Feedback & Error Banners */}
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
            <p className="text-xs text-text-muted font-medium">إجمالي التحويلات</p>
            <div className="text-2xl font-black text-foreground mt-1">
              {isLoading ? <Skeleton className="h-7 w-12" /> : formatArNumber(transfers.length)}
            </div>
            <span className="text-[11px] text-text-muted">طلب مسجل بالنظام</span>
          </div>
          <div className="p-3 bg-primary/10 text-primary rounded-xl">
            <ArrowRightLeft className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">بانتظار الموافقة</p>
            <div className="text-2xl font-black text-amber-600 mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-12" />
              ) : (
                formatArNumber(transfers.filter((t) => t.status === "pending").length)
              )}
            </div>
            <span className="text-[11px] text-amber-600 font-semibold">كميات محجوزة بالمصدر</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">معتمدة وقيد النقل</p>
            <div className="text-2xl font-black text-blue-600 mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-12" />
              ) : (
                formatArNumber(transfers.filter((t) => t.status === "approved").length)
              )}
            </div>
            <span className="text-[11px] text-blue-600 font-semibold">جاهزة للتفريغ والاستلام</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">مكتملة ومستلمة</p>
            <div className="text-2xl font-black text-primary mt-1">
              {isLoading ? (
                <Skeleton className="h-7 w-12" />
              ) : (
                formatArNumber(transfers.filter((t) => t.status === "received").length)
              )}
            </div>
            <span className="text-[11px] text-primary font-semibold">تم ترحيل أرصدتها</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم التحويل، أو اسم المخزن المصدر/الوجهة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">الحالة:</span>
          {["all", "pending", "approved", "received", "rejected"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === st
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {st === "all"
                ? "الكل"
                : st === "pending"
                ? "قيد الانتظار"
                : st === "approved"
                ? "معتمد"
                : st === "received"
                ? "مستلم"
                : "مرفوض"}
            </button>
          ))}
        </div>
      </div>

      {/* Transfers Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-3 px-4 font-bold">رقم الإذن</th>
                <th className="py-3 px-4 font-bold">من مستودع (المصدر)</th>
                <th className="py-3 px-4 font-bold">إلى مستودع (الوجهة)</th>
                <th className="py-3 px-4 font-bold">الأصناف والكميات</th>
                <th className="py-3 px-4 font-bold">تاريخ الطلب</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-3 px-4">
                      <Skeleton className="h-5 w-full rounded-md" />
                    </td>
                  </tr>
                ))
              ) : filteredTransfers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-text-muted">
                    <ArrowRightLeft className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد تحويلات مخزنية مسجلة</p>
                  </td>
                </tr>
              ) : (
                filteredTransfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-foreground">{tr.transfer_number}</span>
                      {tr.notes && (
                        <p className="text-[11px] text-text-muted truncate max-w-xs">{tr.notes}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground">{tr.fromWarehouse?.name || "—"}</span>
                      <span className="block text-[10px] text-text-muted">
                        كود: {tr.fromWarehouse?.code || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground">{tr.toWarehouse?.name || "—"}</span>
                      <span className="block text-[10px] text-text-muted">
                        كود: {tr.toWarehouse?.code || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-black text-primary">
                        {formatArNumber(tr.items?.reduce((acc, curr) => acc + Number(curr.quantity || 0), 0) ?? 0)}{" "}
                        قطعة
                      </span>
                      <span className="text-[11px] text-text-muted block">
                        ({formatArNumber(tr.items?.length ?? 0)} صنف)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-text-muted">{formatArDate(tr.created_at)}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                          tr.status === "received"
                            ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                            : tr.status === "approved"
                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                            : tr.status === "pending"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {tr.status === "received"
                          ? "تم الاستلام"
                          : tr.status === "approved"
                          ? "معتمد للشحن"
                          : tr.status === "pending"
                          ? "قيد المراجعة"
                          : "مرفوض"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setSelectedTransfer(tr)}
                          className="p-1.5 hover:bg-gray-100 rounded-lg text-text-muted hover:text-foreground transition-all"
                          title="تفاصيل الإذن"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {tr.status === "pending" && (
                          <>
                            <button
                              disabled={isSubmitting}
                              onClick={() => handleAction(tr.id, "approve")}
                              className="flex items-center gap-1 bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0A3A2C] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all disabled:opacity-50"
                              title="الموافقة على التحويل"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>موافقة</span>
                            </button>
                            <button
                              disabled={isSubmitting}
                              onClick={() => handleAction(tr.id, "reject")}
                              className="flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1 rounded-lg text-[11px] font-bold transition-all disabled:opacity-50"
                              title="رفض الإذن وإلغاء حجز الرصيد"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>رفض</span>
                            </button>
                          </>
                        )}

                        {tr.status === "approved" && (
                          <button
                            disabled={isSubmitting}
                            onClick={() => handleAction(tr.id, "receive")}
                            className="flex items-center gap-1 bg-primary text-white hover:bg-primary/90 px-3 py-1 rounded-lg text-[11px] font-bold shadow-sm transition-all disabled:opacity-50"
                            title="تأكيد استلام الشحنة بالمخزن الوجهة وترحيل الأرصدة"
                          >
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                            <span>استلام وترحيل</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Details Modal */}
      {selectedTransfer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-primary" />
                  <span>تفاصيل إذن التحويل: {selectedTransfer.transfer_number}</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  من {selectedTransfer.fromWarehouse?.name} إلى {selectedTransfer.toWarehouse?.name}
                </p>
              </div>
              <button
                onClick={() => setSelectedTransfer(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-xl border border-border/50 text-xs">
                <div>
                  <span className="text-text-muted block">الحالة الحالية:</span>
                  <span className="font-bold text-foreground">
                    {selectedTransfer.status === "received"
                      ? "تم الاستلام والترحيل"
                      : selectedTransfer.status === "approved"
                      ? "معتمد للشحن"
                      : selectedTransfer.status === "pending"
                      ? "بانتظار الموافقة"
                      : "مرفوض"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block">منشئ الطلب:</span>
                  <span className="font-bold text-foreground">{selectedTransfer.creator?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-text-muted block">المعتمد / المستلم:</span>
                  <span className="font-bold text-foreground">
                    {selectedTransfer.receiver?.name || selectedTransfer.approver?.name || "—"}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-foreground mb-2">قائمة الأصناف المحولة:</h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="bg-gray-50 text-text-muted border-b border-border">
                        <th className="py-2 px-3 font-bold">الصنف</th>
                        <th className="py-2 px-3 font-bold">الباركود</th>
                        <th className="py-2 px-3 font-bold text-center">الكمية المطلوبة</th>
                        <th className="py-2 px-3 font-bold text-center">الكمية المستلمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedTransfer.items?.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 px-3 font-bold text-foreground">{it.product?.name || "—"}</td>
                          <td className="py-2 px-3 font-mono text-text-muted">{it.product?.barcode || "—"}</td>
                          <td className="py-2 px-3 text-center font-bold text-foreground">
                            {formatArNumber(it.quantity)} {it.product?.unit || "وحدة"}
                          </td>
                          <td className="py-2 px-3 text-center font-black text-primary">
                            {selectedTransfer.status === "received"
                              ? `${formatArNumber(it.received_quantity ?? it.quantity)} ${it.product?.unit || "وحدة"}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedTransfer.notes && (
                <div className="bg-gray-50 p-3 rounded-xl border border-border/50 text-xs">
                  <span className="font-bold text-foreground block mb-0.5">ملاحظات:</span>
                  <p className="text-text-muted">{selectedTransfer.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between mt-5">
              <button
                onClick={() => setSelectedTransfer(null)}
                className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
              >
                إغلاق
              </button>

              <div className="flex items-center gap-2">
                {selectedTransfer.status === "pending" && (
                  <button
                    disabled={isSubmitting}
                    onClick={() => handleAction(selectedTransfer.id, "approve")}
                    className="bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 disabled:opacity-50"
                  >
                    اعتماد التحويل الآن
                  </button>
                )}
                {selectedTransfer.status === "approved" && (
                  <button
                    disabled={isSubmitting}
                    onClick={() => handleAction(selectedTransfer.id, "receive")}
                    className="bg-primary text-white hover:bg-primary/90 px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 disabled:opacity-50"
                  >
                    تأكيد الاستلام بالمخزن
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Transfer Request Modal */}
      {isNewTransferOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-primary" />
                <span>إنشاء طلب تحويل بضاعة بين المخازن</span>
              </h3>
              <button
                onClick={() => {
                  setIsNewTransferOpen(false);
                  setModalError(null);
                }}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {modalError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع المصدر (من) *</label>
                  <select
                    required
                    value={newFromWarehouse}
                    onChange={(e) => setNewFromWarehouse(e.target.value)}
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
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع الوجهة (إلى) *</label>
                  <select
                    required
                    value={newToWarehouse}
                    onChange={(e) => setNewToWarehouse(e.target.value)}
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
              </div>

              <div className="border border-border/80 rounded-xl p-3 bg-gray-50/50 space-y-3">
                <h4 className="text-xs font-bold text-foreground">الصنف والكمية المطلوبة</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">الصنف *</label>
                    <select
                      required
                      value={selectedProduct}
                      onChange={(e) => setSelectedProduct(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-border rounded-xl text-foreground"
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
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">الكمية المحولة *</label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={transferQuantity}
                      onChange={(e) => setTransferQuantity(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-border rounded-xl text-foreground"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">سبب التحويل أو ملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="سبب النقل، رقم لوحة الشاحنة، اسم السائق..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewTransferOpen(false);
                    setModalError(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || warehouses.length < 2 || products.length === 0}
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الإرسال..." : "إرسال طلب التحويل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
