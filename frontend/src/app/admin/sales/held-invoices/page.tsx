"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Play,
  Trash2,
  Printer,
  Search,
  RefreshCw,
  Receipt,
  User,
  Package,
  ArrowRight,
  Barcode,
  DollarSign,
  AlertCircle,
  Eye,
  X
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function HeldInvoicesPage() {
  const router = useRouter();
  const [heldInvoices, setHeldInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);

  const fetchHeldInvoices = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`http://127.0.0.1:8001/api/sales/suspended`);
      const data = await res.json();
      if (data.status === "success") {
        setHeldInvoices(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHeldInvoices();
  }, []);

  const handleDeleteHeld = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه الفاتورة المعلقة نهائياً؟")) return;
    try {
      await fetch(`http://127.0.0.1:8001/api/sales/suspended/${id}`, { method: "DELETE" });
      setHeldInvoices((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert("تعذر حذف الفاتورة المعلقة");
    }
  };

  const handleRestoreToPos = (invoice: any) => {
    // Save to localStorage or pass query to POS screen
    try {
      localStorage.setItem("restored_suspended_invoice", JSON.stringify(invoice));
    } catch (e) {}
    router.push(`/pos?restore_id=${invoice.id}`);
  };

  const filteredInvoices = heldInvoices.filter((inv) => {
    const q = searchQuery.toLowerCase();
    return (
      (inv.customer_name && inv.customer_name.toLowerCase().includes(q)) ||
      (inv.hold_reason && inv.hold_reason.toLowerCase().includes(q)) ||
      String(inv.id).includes(q)
    );
  });

  const totalHeldAmount = heldInvoices.reduce((sum, item) => sum + (Number(item.total_amount) || 0), 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-amber-50 border border-amber-100 rounded-xl flex items-center justify-center text-amber-600">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">إدارة الفواتير المعلقة (Held Invoices)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              متابعة واسترجاع الفواتير المؤجلة والمحفوظة مؤقتاً أثناء عمل الكاشير
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchHeldInvoices}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border rounded-xl text-slate-600 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-amber-600" : ""}`} />
          </button>
          <Link
            href="/pos"
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Play className="w-4 h-4" />
            الانتقال لشاشة الكاشير (POS)
          </Link>
        </div>
      </div>

      {/* KPI & Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">عدد الفواتير المعلقة</span>
            <span className="text-xl font-black text-amber-600">{heldInvoices.length} فاتورة</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي قيمة الفواتير المعلقة</span>
            <span className="text-xl font-black text-emerald-700">{totalHeldAmount.toFixed(2)} ر.س</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Barcode className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">اختصار الكاشير السريع</span>
            <span className="text-xs font-bold text-blue-700">اضغط F9 في شاشة البيع للحفظ/الاسترجاع</span>
          </div>
        </div>
      </div>

      {/* Held Invoices Cards Grid */}
      <div className="space-y-4">
        {/* Search */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم العميل، سبب التعليق، أو الرقم..."
              className="w-full bg-slate-50 border border-border rounded-xl pr-10 pl-4 py-2 text-xs font-medium focus:outline-hidden focus:border-amber-500"
            />
          </div>
          <span className="text-xs text-slate-400">
            يتم الاحتفاظ بالفواتير المعلقة حتى إتمامها أو حذفها
          </span>
        </div>

        {/* Invoices List / Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-border p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="size-8 rounded-lg" />
                    <div className="space-y-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-2 py-1">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <Skeleton className="h-6 w-20" />
                  <div className="flex gap-2">
                    <Skeleton className="size-8 rounded-xl" />
                    <Skeleton className="h-8 w-20 rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-border text-center text-slate-400">
            <Clock className="w-12 h-12 stroke-1 mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">لا توجد فواتير معلقة حالياً</p>
            <p className="text-xs text-slate-400 mt-1">
              عندما يقوم الكاشير بتعليق فاتورة عبر مفتاح F9، ستظهر هنا فوراً
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredInvoices.map((inv) => {
              const items = inv.items_data || [];
              const itemsCount = items.length;

              return (
                <div
                  key={inv.id}
                  className="bg-white rounded-2xl border border-border hover:border-amber-400 hover:shadow-md transition-all p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs">
                          #{inv.id}
                        </div>
                        <div>
                          <p className="font-bold text-xs text-slate-800">
                            {inv.customer_name || "عميل بدون اسم"}
                          </p>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(inv.created_at).toLocaleTimeString("ar-EG", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        معلقة
                      </span>
                    </div>

                    {/* Reason */}
                    {inv.hold_reason && (
                      <div className="text-xs bg-slate-50 p-2.5 rounded-xl text-slate-600 border border-border">
                        <span className="font-bold text-slate-500 block text-[10px]">سبب التعليق:</span>
                        {inv.hold_reason}
                      </div>
                    )}

                    {/* Items Sample */}
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>عدد الأصناف:</span>
                        <span className="font-bold text-slate-700">{itemsCount} صنف</span>
                      </div>
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>إجمالي القيمة:</span>
                        <span className="font-bold text-emerald-600 text-sm">
                          {Number(inv.total_amount).toFixed(2)} ر.س
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => handleRestoreToPos(inv)}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      استرجاع للـ POS
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="p-2 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-xl border border-border transition-colors cursor-pointer"
                      title="عرض التفاصيل"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHeld(inv.id)}
                      className="p-2 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl border border-rose-100 transition-colors cursor-pointer"
                      title="حذف الفاتورة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Invoice Details Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-slate-800 text-sm">
                  تفاصيل الفاتورة المعلقة #{selectedInvoice.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs space-y-2">
              <p>
                <strong className="text-slate-500">العميل:</strong> {selectedInvoice.customer_name || "نقدي"}
              </p>
              <p>
                <strong className="text-slate-500">وقت التعليق:</strong>{" "}
                {new Date(selectedInvoice.created_at).toLocaleString("ar-EG")}
              </p>
              {selectedInvoice.hold_reason && (
                <p>
                  <strong className="text-slate-500">سبب التعليق:</strong> {selectedInvoice.hold_reason}
                </p>
              )}
            </div>

            <div className="border border-border rounded-xl overflow-hidden max-h-52 overflow-y-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-border">
                  <tr>
                    <th className="p-2">الصنف</th>
                    <th className="p-2 text-center">الكمية</th>
                    <th className="p-2 text-center">السعر</th>
                    <th className="p-2 text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(selectedInvoice.items_data || []).map((item: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium text-slate-800">{item.product_name || item.name}</td>
                      <td className="p-2 text-center">{item.quantity || item.qty}</td>
                      <td className="p-2 text-center">{Number(item.price || item.unit_price).toFixed(2)}</td>
                      <td className="p-2 text-center font-bold text-emerald-600">
                        {Number((item.quantity || item.qty) * (item.price || item.unit_price)).toFixed(2)} ر.س
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-border text-xs">
              <span className="font-bold text-slate-600">الإجمالي الكلي:</span>
              <span className="font-black text-emerald-700 text-base">
                {Number(selectedInvoice.total_amount).toFixed(2)} ر.س
              </span>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleRestoreToPos(selectedInvoice)}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                استرجاع للـ POS الآن
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-5 py-2.5 rounded-xl font-bold text-xs"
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
