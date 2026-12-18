"use client";

import { useState } from "react";
import Link from "next/link";
import { authFetch } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileSpreadsheet,
  ImagePlus,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";

interface BulkImportItemReport {
  source: string;
  status: "matched_unit" | "matched_product" | "unmatched" | "rejected";
  target_type: "unit" | "product" | null;
  product_id: number | null;
  product_name: string | null;
  unit_id: number | null;
  unit_name: string | null;
  url: string | null;
  reason: string | null;
}

interface BulkImportResponse {
  status: string;
  dry_run: boolean;
  summary: {
    total: number;
    matched_units: number;
    matched_products: number;
    unmatched: number;
    rejected: number;
    imported: number;
  };
  items: BulkImportItemReport[];
}

export default function BulkMediaImportPage() {
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [report, setReport] = useState<BulkImportResponse | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleDownloadTemplate = () => {
    const csvContent =
      "\uFEFF" +
      [
        "sku,product_barcode,unit_barcode,unit_name,image,is_primary",
        "PEPSI-330,628100001001,628100001001,قطعة,628100001001.jpg,true",
        "PEPSI-330,628100001001,628100001024,كرتونة,PEPSI-330__كرتونة.webp,true",
        "WATER-500,628100002001,,,https://cdn.example.com/water-500.png,true",
      ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "muqtaren-bulk-media-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const runImport = async (dryRun: boolean) => {
    if (!zipFile && !csvFile) {
      setBanner({ type: "error", text: "يرجى اختيار ملف ZIP أو CSV أولاً قبل المتابعة." });
      return;
    }

    setIsSubmitting(true);
    setBanner(null);

    try {
      const formData = new FormData();
      if (zipFile) formData.append("zip_file", zipFile);
      if (csvFile) formData.append("csv_file", csvFile);
      formData.append("dry_run", dryRun ? "true" : "false");

      const res = await authFetch("/api/products/media/bulk-import", {
        method: "POST",
        body: formData,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        setBanner({
          type: "error",
          text: json?.message || "تعذر معالجة ملفات الاستيراد، يرجى التحقق من التنسيق.",
        });
        return;
      }

      const typed = json as BulkImportResponse;
      setReport(typed);
      if (dryRun) {
        setBanner({
          type: "success",
          text: `تم الفحص التجريبي (Dry-Run): جاهز لربط ${formatArNumber(
            typed.summary.matched_units + typed.summary.matched_products
          )} صورة من أصل ${formatArNumber(typed.summary.total)}.`,
        });
      } else {
        setBanner({
          type: "success",
          text: `تم حفظ وربط ${formatArNumber(typed.summary.imported)} صورة بقاعدة البيانات والتخزين بنجاح.`,
        });
      }
    } catch {
      setBanner({ type: "error", text: "حدث خطأ في الاتصال بالخادم أثناء الاستيراد." });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center justify-between ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="hover:underline">
            إغلاق
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-foreground">
                الاستيراد الجماعي لصور المنتجات والوحدات
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#ECFDF5] text-primary border border-[#BBF7D0]">
                ZIP / CSV
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              ارفع مجلد صور مضغوط (ZIP) أو جدول CSV ليتم ربط الصور تلقائيًا بـ SKU المنتج أو باركود كل وحدة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-foreground px-4 py-2.5 rounded-xl text-xs font-bold transition-colors"
        >
          <Download className="w-4 h-4 text-primary" />
          <span>تحميل قالب CSV نموذجي</span>
        </button>
      </div>

      {/* Naming Conventions & Upload Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-border shadow-sm p-5 space-y-4">
          <h3 className="text-sm font-black text-foreground flex items-center gap-2 border-b border-border pb-2.5">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span>قواعد المطابقة التلقائية الذكية</span>
          </h3>

          <ul className="space-y-2.5 text-xs text-text-muted leading-relaxed">
            <li className="bg-gray-50 p-3 rounded-xl border border-border/70">
              <strong className="text-foreground block mb-0.5">1. بباركود الوحدة مباشرة:</strong>
              مثال: <code className="font-mono text-primary">628100001024.jpg</code> — يربط الصورة بوحدة الكرتونة أو الحبة التي تحمل نفس الباركود.
            </li>
            <li className="bg-gray-50 p-3 rounded-xl border border-border/70">
              <strong className="text-foreground block mb-0.5">2. برمز الصنف واسم الوحدة:</strong>
              مثال: <code className="font-mono text-primary">PEPSI-330__كرتونة.webp</code> — يستخدم شرطتين سفليتين <code>__</code> للفصل.
            </li>
            <li className="bg-gray-50 p-3 rounded-xl border border-border/70">
              <strong className="text-foreground block mb-0.5">3. برمز SKU أو باركود الصنف:</strong>
              مثال: <code className="font-mono text-primary">PEPSI-330.png</code> — يربط الصورة كصورة أساسية للصنف.
            </li>
            <li className="bg-gray-50 p-3 rounded-xl border border-border/70">
              <strong className="text-foreground block mb-0.5">4. تعدد الصور لنفس الوحدة:</strong>
              أضف لاحقة رقمية مثل <code className="font-mono text-primary">628100001024_1.jpg</code>، <code className="font-mono text-primary">_2.jpg</code> لترتيب المعرض.
            </li>
          </ul>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-border shadow-sm p-5 space-y-5">
          <h3 className="text-sm font-black text-foreground flex items-center gap-2 border-b border-border pb-2.5">
            <ImagePlus className="w-4 h-4 text-primary" />
            <span>اختيار الملفات وبدء الاستيراد</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="border-2 border-dashed border-border hover:border-primary rounded-2xl p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer bg-gray-50/70 transition-colors">
              <FileArchive className="w-8 h-8 text-primary" />
              <span className="text-xs font-black text-foreground">أرشيف الصور (ZIP)</span>
              <span className="text-[11px] text-text-muted">
                {zipFile ? `${zipFile.name} (${formatArNumber(Math.round(zipFile.size / 1024))} ك.ب)` : "JPG, PNG, WEBP, AVIF بحد أقصى 50MB"}
              </span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => setZipFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <label className="border-2 border-dashed border-border hover:border-primary rounded-2xl p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer bg-gray-50/70 transition-colors">
              <FileSpreadsheet className="w-8 h-8 text-emerald-700" />
              <span className="text-xs font-black text-foreground">جدول الربط (CSV اختياري)</span>
              <span className="text-[11px] text-text-muted">
                {csvFile ? `${csvFile.name} (${formatArNumber(Math.round(csvFile.size / 1024))} ك.ب)` : "يربط أعمدة SKU/Unit بروابط URL أو صور داخل الـ ZIP"}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 flex-wrap pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => runImport(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold disabled:opacity-50"
            >
              <Eye className="w-4 h-4" />
              <span>{isSubmitting ? "جاري الفحص..." : "فحص ومعاينة قبل الحفظ (Dry-Run)"}</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => runImport(false)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black shadow-md shadow-primary/20 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>{isSubmitting ? "جاري الرفع والحفظ..." : "اعتماد وحفظ الصور نهائيًا"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Report Summary & Table */}
      {report && (
        <div className="bg-white rounded-2xl border border-border shadow-sm p-5 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border pb-3">
            <h3 className="text-sm font-black text-foreground">
              {report.dry_run ? "نتيجة المعاينة التجريبية (لم يتم الحفظ بعد)" : "تقرير الاستيراد الفعلي المكتمل"}
            </h3>
            <span className="text-xs font-bold text-text-muted">
              {`إجمالي العناصر المفحوصة: ${formatArNumber(report.summary.total)}`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="p-3 rounded-xl bg-gray-50 border border-border">
              <span className="text-[11px] text-text-muted block">الإجمالي</span>
              <span className="text-lg font-black text-foreground">{formatArNumber(report.summary.total)}</span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-[11px] text-emerald-700 block">مطابق لوحدات</span>
              <span className="text-lg font-black text-emerald-800">{formatArNumber(report.summary.matched_units)}</span>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <span className="text-[11px] text-blue-700 block">مطابق لمنتجات</span>
              <span className="text-lg font-black text-blue-800">{formatArNumber(report.summary.matched_products)}</span>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-[11px] text-amber-700 block">غير مطابق</span>
              <span className="text-lg font-black text-amber-800">{formatArNumber(report.summary.unmatched)}</span>
            </div>
            <div className="p-3 rounded-xl bg-red-50 border border-red-200">
              <span className="text-[11px] text-red-700 block">مرفوض أمنيًا</span>
              <span className="text-lg font-black text-red-800">{formatArNumber(report.summary.rejected)}</span>
            </div>
          </div>

          <div className="overflow-x-auto border border-border rounded-2xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50 text-text-muted font-bold">
                <tr>
                  <th className="py-2.5 px-3">الملف / المصدر</th>
                  <th className="py-2.5 px-3">الحالة</th>
                  <th className="py-2.5 px-3">المنتج المستهدف</th>
                  <th className="py-2.5 px-3">الوحدة</th>
                  <th className="py-2.5 px-3">الملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.items.map((item, idx) => {
                  const previewUrl = resolveMediaPreviewUrl(item.url);
                  return (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-foreground">
                        <div className="flex items-center gap-2">
                          {!report.dry_run && previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={item.source}
                              className="w-8 h-8 rounded-lg object-cover border border-border shrink-0"
                            />
                          ) : null}
                          <span className="truncate max-w-[220px]">{item.source}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {item.status === "matched_unit" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> ربط بوحدة
                          </span>
                        )}
                        {item.status === "matched_product" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> ربط بمنتج
                          </span>
                        )}
                        {item.status === "unmatched" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                            <AlertCircle className="w-3.5 h-3.5" /> غير مطابق
                          </span>
                        )}
                        {item.status === "rejected" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[11px]">
                            <XCircle className="w-3.5 h-3.5" /> مرفوض
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-foreground">
                        {item.product_name || "—"}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-primary">
                        {item.unit_name || (item.target_type === "product" ? "صورة عامة للمنتج" : "—")}
                      </td>
                      <td className="py-2.5 px-3 text-text-muted">{item.reason || "جاهز"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
