"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { authFetch } from "@/lib/api";
import { formatArNumber, formatArDate } from "@/lib/store-currency";
import {
  Calendar,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
} from "lucide-react";

interface ExpiryRow {
  id: number;
  batchCode: string;
  productName: string;
  barcode: string;
  expiryDate: string;
  daysLeft: number;
  stock: number;
  unit: string;
  status: "expired" | "urgent" | "critical" | "warning" | "good";
}

function computeExpiryStatus(daysLeft: number): ExpiryRow["status"] {
  if (daysLeft < 0) return "expired";
  if (daysLeft <= 10) return "urgent";
  if (daysLeft <= 30) return "critical";
  if (daysLeft <= 90) return "warning";
  return "good";
}

export default function ExpiriesPage() {
  const [batches, setBatches] = useState<ExpiryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterState, setFilterState] = useState<"all" | "expired" | "urgent" | "critical" | "good">("all");

  const loadExpiries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/products?per_page=500");
      const data = await res.json().catch(() => null);
      const rows = (data?.data?.data ?? data?.data ?? []) as Array<Record<string, unknown>>;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const mapped: ExpiryRow[] = [];
      for (const p of rows) {
        const expRaw = p.expiry_date ? String(p.expiry_date).slice(0, 10) : "";
        if (!expRaw) continue;
        const expDate = new Date(expRaw);
        if (Number.isNaN(expDate.getTime())) continue;
        expDate.setHours(0, 0, 0, 0);
        const daysLeft = Math.round((expDate.getTime() - today.getTime()) / 86400000);
        const id = Number(p.id ?? 0);
        mapped.push({
          id,
          batchCode: String(p.batch_number ?? `EXP-${String(id).padStart(4, "0")}`),
          productName: String(p.name ?? ""),
          barcode: String(p.barcode ?? p.sku ?? "—"),
          expiryDate: expRaw,
          daysLeft,
          stock: Number(p.stock_quantity ?? 0),
          unit: String(p.unit ?? "قطعة"),
          status: computeExpiryStatus(daysLeft),
        });
      }

      mapped.sort((a, b) => a.daysLeft - b.daysLeft);
      setBatches(mapped);
    } catch {
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpiries();
  }, [loadExpiries]);

  const urgentOrExpired = batches.filter((b) => b.daysLeft <= 15);
  const nearExpiry = batches.filter((b) => b.daysLeft > 15 && b.daysLeft <= 30);
  const safeBatches = batches.filter((b) => b.daysLeft > 90);
  const safePercent = batches.length > 0 ? Math.round((safeBatches.length / batches.length) * 100) : 0;

  const filtered = batches.filter((b) => {
    if (filterState === "all") return true;
    if (filterState === "expired") return b.daysLeft < 0;
    if (filterState === "urgent") return b.daysLeft >= 0 && b.daysLeft <= 15;
    if (filterState === "critical") return b.daysLeft > 15 && b.daysLeft <= 30;
    return b.daysLeft > 30;
  });

  const handleExportCsv = () => {
    const header = ["الكود", "الصنف", "الباركود", "تاريخ الانتهاء", "الأيام المتبقية", "الكمية", "الوحدة"].join(",");
    const lines = filtered.map((b) =>
      [b.batchCode, `"${b.productName}"`, b.barcode, b.expiryDate, b.daysLeft, b.stock, b.unit].join(","),
    );
    const blob = new Blob(["\uFEFF" + [header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "expiries-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              متابعة تواريخ الصلاحية والتشغيلات (الوارد أولاً يُصرف أولاً)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              تتبع تواريخ انتهاء الصلاحية الفعلية لأصناف متجرك وتنبيهات قرب الانتهاء
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadExpiries}
            className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>تصدير تقرير الصلاحيات</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-red-50 border border-red-200 p-5 rounded-2xl text-red-900">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">منتهية أو حرجة (أقل من 15 يوم)</span>
            <AlertTriangle className="w-5 h-5 text-danger" />
          </div>
          <span className="text-2xl font-black text-danger block mt-1">
            {formatArNumber(urgentOrExpired.length, { maximumFractionDigits: 0 })} صنف (
            {formatArNumber(urgentOrExpired.reduce((s, b) => s + b.stock, 0), { maximumFractionDigits: 0 })} وحدة)
          </span>
          <p className="text-[11px] text-red-700 mt-1">تستلزم المراجعة الفورية أو إيقاف البيع للمنتهي</p>
        </div>

        <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl text-amber-900">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">تنبيه قرب انتهاء (16 إلى 30 يوم)</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <span className="text-2xl font-black text-amber-700 block mt-1">
            {formatArNumber(nearExpiry.length, { maximumFractionDigits: 0 })} صنف (
            {formatArNumber(nearExpiry.reduce((s, b) => s + b.stock, 0), { maximumFractionDigits: 0 })} وحدة)
          </span>
          <p className="text-[11px] text-amber-800 mt-1">متابعة سريعة مع الكاشير</p>
        </div>

        <div className="bg-[#ECFDF5] border border-[#BBF7D0] p-5 rounded-2xl text-[#052E1C]">
          <div className="flex justify-between items-center mb-1">
            <span className="text-xs font-bold">صلاحية آمنة (أكثر من 90 يوم)</span>
            <CheckCircle2 className="w-5 h-5 text-primary" />
          </div>
          <span className="text-2xl font-black text-[#0A3A2C] block mt-1">
            {batches.length === 0 ? "0 صنف" : `${formatArNumber(safePercent, { maximumFractionDigits: 0 })}% من الأصناف`}
          </span>
          <p className="text-[11px] text-[#0F4C3A] mt-1">
            {batches.length === 0 ? "لا توجد أصناف بتاريخ صلاحية بعد" : `${formatArNumber(safeBatches.length, { maximumFractionDigits: 0 })} صنف بصلاحية آمنة`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {[
          { id: "all", label: "الكل" },
          { id: "expired", label: "منتهية الصلاحية" },
          { id: "urgent", label: "حرجة (≤ 15 يوم)" },
          { id: "critical", label: "قريب الانتهاء (≤ 30 يوم)" },
          { id: "good", label: "آمنة (> 30 يوم)" },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setFilterState(f.id as typeof filterState)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterState === f.id ? "bg-primary text-white" : "bg-white border border-border text-text-muted hover:bg-gray-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">المرجع</th>
                <th className="py-3.5 px-4">اسم الصنف</th>
                <th className="py-3.5 px-4">الباركود</th>
                <th className="py-3.5 px-4">تاريخ الانتهاء</th>
                <th className="py-3.5 px-4">المدة المتبقية</th>
                <th className="py-3.5 px-4">الكمية بالمخزن</th>
                <th className="py-3.5 px-4">حالة الصلاحية</th>
                <th className="py-3.5 px-4 text-center">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted font-bold">
                    جاري فحص تواريخ صلاحية الأصناف...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-text-muted">
                    <Calendar className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold text-sm text-foreground">لا توجد أصناف بتواريخ صلاحية مسجلة حالياً</p>
                    <p className="text-[11px] mt-1">
                      عند إضافة صنف بنوع «منتج ذو تاريخ صلاحية» وتحديد تاريخ الانتهاء سيظهر هنا تلقائياً
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/80">
                    <td className="py-3.5 px-4 font-mono font-bold">{b.batchCode}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">{b.productName}</td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">{b.barcode}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground" dir="ltr">
                      {formatArDate(b.expiryDate)}
                    </td>
                    <td className="py-3.5 px-4 font-black">
                      {b.daysLeft < 0 ? (
                        <span className="text-red-700">
                          منتهي منذ {formatArNumber(Math.abs(b.daysLeft), { maximumFractionDigits: 0 })} يوم
                        </span>
                      ) : b.daysLeft === 0 ? (
                        <span className="text-danger">ينتهي اليوم</span>
                      ) : b.daysLeft <= 10 ? (
                        <span className="text-danger">{formatArNumber(b.daysLeft, { maximumFractionDigits: 0 })} أيام فقط</span>
                      ) : b.daysLeft <= 30 ? (
                        <span className="text-amber-600">{formatArNumber(b.daysLeft, { maximumFractionDigits: 0 })} يوماً</span>
                      ) : (
                        <span className="text-primary">{formatArNumber(b.daysLeft, { maximumFractionDigits: 0 })} يوماً</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-bold">
                      {formatArNumber(b.stock, { maximumFractionDigits: 0 })} {b.unit}
                    </td>
                    <td className="py-3.5 px-4">
                      {b.status === "expired" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white">
                          منتهي الصلاحية
                        </span>
                      )}
                      {b.status === "urgent" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-danger border border-red-300">
                          حرج جداً
                        </span>
                      )}
                      {b.status === "critical" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                          قريب الانتهاء
                        </span>
                      )}
                      {b.status === "warning" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          متوسط الصلاحية
                        </span>
                      )}
                      {b.status === "good" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                          صلاحية كافية
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Link
                        href={`/admin/products/${b.id}/edit`}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-foreground rounded-lg font-bold text-[10px]"
                      >
                        تحديث الصنف
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
