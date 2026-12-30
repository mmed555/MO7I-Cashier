"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  FileText,
  ArrowRight,
  Printer,
  Download,
  Send,
  Search,
  Filter,
  Calendar,
  Coins,
  TrendingDown,
  TrendingUp,
  ReceiptText,
  User,
  Phone,
  RefreshCw,
  Clock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Sparkles,
  X,
  ArrowUpRight,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { CustomerPayoutModal } from "@/components/customers/CustomerPayoutModal";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export default function CustomerStatementPage() {
  const params = useParams();
  const id = params?.id;
  const { symbol: currencySymbol } = useStoreCurrency();

  const [statementData, setStatementData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // R8-9: a failed first load used to leave an empty "عميل غير محدد" page with zeros and no way to recover.
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  // Filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  // WhatsApp Share Modal
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sendingWhatsAppApi, setSendingWhatsAppApi] = useState(false);
  const [whatsAppNotice, setWhatsAppNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);

  const fetchStatement = async () => {
    if (!id) return;
    const seq = ++requestSeq.current;
    setIsLoading(true);
    setLoadError(null);

    let url = `${API_BASE}/customers/${id}/statement?type=${typeFilter}`;
    if (startDate) url += `&start_date=${startDate}`;
    if (endDate) url += `&end_date=${endDate}`;

    let lastError = "تعذّر تحميل كشف الحساب. تحقق من الاتصال ثم أعد المحاولة.";
    // One silent retry covers the transient first-load failure (token/tenant headers not ready, cold backend).
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 800));
      if (seq !== requestSeq.current) return;
      try {
        const res = await fetch(url, { headers: getAuthHeaders() });
        const data = await res.json().catch(() => null);
        if (seq !== requestSeq.current) return;
        if (res.ok && data?.status === "success") {
          setStatementData(data);
          setIsLoading(false);
          return;
        }
        lastError = data?.message || lastError;
      } catch (err) {
        console.error(err);
      }
    }

    if (seq !== requestSeq.current) return;
    setLoadError(lastError);
    setIsLoading(false);
  };

  useEffect(() => {
    fetchStatement();
  }, [id, startDate, endDate, typeFilter]);

  const customer = statementData?.customer;
  const summary = statementData?.summary;
  const ledger = statementData?.ledger || [];

  // Generate formatted WhatsApp statement message
  const generateWhatsAppMessage = () => {
    if (!customer) return "";
    const netBalance = Number(customer.current_balance) || 0;
    const todayStr = formatArDate(new Date());

    return `*📄 كشف حساب مالي*
----------------------------------
*👤 العميل:* ${customer.name}
*🆔 كود العميل:* ${customer.code || "-"}
*📅 التاريخ:* ${todayStr}
----------------------------------
*📊 ملخص الحساب المالي:*
- الرصيد الافتتاحي: ${formatArNumber(Number(summary?.opening_balance || 0))} ${currencySymbol}
- إجمالي المشتريات (+): ${formatArNumber(Number(summary?.total_debit || 0))} ${currencySymbol}
- إجمالي المدفوعات/المرتجع (-): ${formatArNumber(Number(summary?.total_credit || 0))} ${currencySymbol}
----------------------------------
*🔴 صافي المديونية الحالية المستحقة:* ${formatArNumber(netBalance)} ${currencySymbol}
*📅 موعد السداد الدوري:* يوم ${customer.monthly_payment_day || 1} في الشهر
----------------------------------
*ملاحظة:* يرجى مراجعة إدارة الحسابات في حال وجود أي استفسار. شاكرين لتعاملكم معنا.`;
  };

  const handleCopyWhatsApp = () => {
    navigator.clipboard.writeText(generateWhatsAppMessage());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenWhatsAppWeb = () => {
    const phone = customer?.phone_1?.replace(/[^0-9]/g, "") || "";
    const msg = encodeURIComponent(generateWhatsAppMessage());
    window.open(`https://wa.me/${phone}?text=${msg}`, "_blank");
  };

  // Export to CSV / Excel
  const handleExportCSV = () => {
    if (!ledger.length) return;
    const headers = ["التاريخ", "رقم المستند", "نوع الحركة", "البيان", "مدين (عليه)", "دائن (له)", "الرصيد التراكمي", "المسؤول"];
    const rows = ledger.map((item: any) => [
      item.date,
      item.doc_no,
      item.type,
      `"${item.description || ""}"`,
      Number(item.debit || 0).toFixed(2),
      Number(item.credit || 0).toFixed(2),
      Number(item.running_balance || 0).toFixed(2),
      item.user,
    ]);

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `statement_${customer?.code || "customer"}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-12">
      {loadError && !isLoading && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700"
        >
          <p className="text-sm font-bold">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchStatement()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customers"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-[#ECFDF5] border border-[#DCFCE7] rounded-xl flex items-center justify-center text-primary">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            {isLoading && !customer ? (
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-3.5 w-64" />
              </div>
            ) : (
              <>
                <h1 className="text-xl font-bold text-slate-800">
                  كشف حساب العميل: {customer?.name || "عميل غير محدد"}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  كود: {customer?.code || "—"} • هاتف: {customer?.phone_1 || "غير مسجل"} • العنوان: {customer?.address || "غير مسجل"}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Payout Credit Balance Button (visible when customer has credit balance < 0) */}
          {customer && Number(customer.current_balance) < 0 && (
            <button
              type="button"
              onClick={() => setIsPayoutModalOpen(true)}
              className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>صرف رصيد للعميل</span>
            </button>
          )}

          {/* WhatsApp Share Button */}
          <button
            type="button"
            onClick={() => setIsWhatsAppModalOpen(true)}
            disabled={!customer}
            className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
            <span>إرسال بالواتساب</span>
          </button>

          {/* Export Excel */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-border px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-primary" />
            <span>تصدير Excel</span>
          </button>

          {/* Print */}
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-border px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>طباعة</span>
          </button>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Opening Balance */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">الرصيد الافتتاحي</span>
            <span className="text-xl font-black text-slate-800 font-mono">
              {formatArNumber(Number(summary?.opening_balance || 0))} {currencySymbol}
            </span>
          </div>
        </div>

        {/* Total Debit */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي المشتريات (مدين +)</span>
            <span className="text-xl font-black text-rose-600 font-mono">
              {formatArNumber(Number(summary?.total_debit || 0))} {currencySymbol}
            </span>
          </div>
        </div>

        {/* Total Credit */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] text-primary flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">إجمالي السداد والمرتجع (دائن -)</span>
            <span className="text-xl font-black text-[#0A3A2C] font-mono">
              {formatArNumber(Number(summary?.total_credit || 0))} {currencySymbol}
            </span>
          </div>
        </div>

        {/* Net Current Balance */}
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <ReceiptText className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 block">صافي الرصيد الحالي المستحق</span>
            <span className="text-xl font-black text-purple-700 font-mono">
              {formatArNumber(Number(customer?.current_balance || 0))} {currencySymbol}
            </span>
          </div>
        </div>
      </div>

      {/* Statement Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        {/* Statement Filters */}
        <div className="p-4 border-b border-border bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Start Date */}
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-600">من:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-white border border-border rounded-xl px-2.5 py-1.5 text-xs font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* End Date */}
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-600">إلى:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-white border border-border rounded-xl px-2.5 py-1.5 text-xs font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Type Filter */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-white border border-border rounded-xl px-3 py-1.5 font-bold text-slate-700 focus:outline-hidden focus:border-primary"
            >
              <option value="all">جميع الحركات</option>
              <option value="invoice">فواتير مبيعات</option>
              <option value="return">مرتجعات مبيعات</option>
              <option value="collection">إيصالات تحصيل وسداد</option>
              <option value="payout">سندات صرف للعميل</option>
            </select>
          </div>

          <span className="text-slate-400">عدد العمليات: {formatArNumber(ledger.length)} حركة</span>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">التاريخ والوقت</th>
                <th className="p-3.5">رقم المستند</th>
                <th className="p-3.5">نوع الحركة</th>
                <th className="p-3.5">البيان / التفاصيل</th>
                <th className="p-3.5 text-center text-rose-700">مدين (عليه - مشتريات/صرف)</th>
                <th className="p-3.5 text-center text-[#0A3A2C]">دائن (له - سداد/مرتجع)</th>
                <th className="p-3.5 text-center">الرصيد التراكمي</th>
                <th className="p-3.5 text-center">المسؤول</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {isLoading ? (
                <TableSkeleton columns={8} rows={6} />
              ) : ledger.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400 font-sans">
                    <FileText className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300" />
                    لا توجد حركات مسجلة لهذا العميل خلال الفترة المحددة
                  </td>
                </tr>
              ) : (
                ledger.map((row: any) => {
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3.5 text-slate-600">{formatArDate(row.date)}</td>
                      <td className="p-3.5 font-bold text-slate-800">{row.doc_no}</td>
                      <td className="p-3.5 font-sans font-bold">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            row.type_key === "invoice"
                              ? "bg-blue-50 text-blue-700 border border-blue-100"
                              : row.type_key === "collection"
                              ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#DCFCE7]"
                              : row.type_key === "payout"
                              ? "bg-rose-50 text-rose-700 border border-rose-100"
                              : row.type_key === "return"
                              ? "bg-amber-50 text-amber-700 border border-amber-100"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {row.type}
                        </span>
                      </td>
                      <td className="p-3.5 font-sans text-slate-700">{row.description}</td>
                      <td className="p-3.5 text-center font-bold text-rose-600">
                        {Number(row.debit) > 0 ? `${formatArNumber(Number(row.debit))} ${currencySymbol}` : "—"}
                      </td>
                      <td className="p-3.5 text-center font-bold text-primary">
                        {Number(row.credit) > 0 ? `${formatArNumber(Number(row.credit))} ${currencySymbol}` : "—"}
                      </td>
                      <td className="p-3.5 text-center font-black text-slate-800">
                        {formatArNumber(Number(row.running_balance))} {currencySymbol}
                      </td>
                      <td className="p-3.5 text-center font-sans text-slate-500">{row.user}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Totals Footer */}
            {ledger.length > 0 && (
              <tfoot className="bg-slate-50 font-bold border-t-2 border-border text-xs">
                <tr>
                  <td colSpan={4} className="p-3.5 text-slate-800 font-sans">
                    المجموع الكلي للحركات:
                  </td>
                  <td className="p-3.5 text-center text-rose-700 font-mono font-black">
                    {formatArNumber(Number(summary?.total_debit || 0))} {currencySymbol}
                  </td>
                  <td className="p-3.5 text-center text-[#0A3A2C] font-mono font-black">
                    {formatArNumber(Number(summary?.total_credit || 0))} {currencySymbol}
                  </td>
                  <td className="p-3.5 text-center text-purple-700 font-mono font-black">
                    {formatArNumber(Number(customer?.current_balance || 0))} {currencySymbol}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* WhatsApp Share Modal */}
      {isWhatsAppModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-[#ECFDF5] text-primary rounded-xl flex items-center justify-center">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">مشاركة كشف الحساب عبر الواتساب</h3>
                  <p className="text-[11px] text-slate-400">إرسال تقرير الحساب مباشرة إلى هاتف العميل</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWhatsAppModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Message Preview Box */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">معاينة نص الرسالة</label>
              <textarea
                readOnly
                rows={9}
                value={generateWhatsAppMessage()}
                className="w-full bg-slate-50 border border-border rounded-xl p-3 text-xs font-mono text-slate-800 focus:outline-hidden leading-relaxed"
              />
            </div>

            {whatsAppNotice && (
              <div
                className={`p-2.5 rounded-xl text-[11px] font-bold ${
                  whatsAppNotice.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {whatsAppNotice.text}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>{copied ? "تم النسخ!" : "نسخ"}</span>
              </button>
              <button
                type="button"
                disabled={sendingWhatsAppApi}
                onClick={async () => {
                  const cust = statementData?.customer;
                  const phone = cust?.phone_1 || cust?.phone_2 || "";
                  if (!phone) {
                    setWhatsAppNotice({ type: "error", text: "لا يوجد رقم هاتف مسجل للعميل." });
                    return;
                  }
                  setSendingWhatsAppApi(true);
                  setWhatsAppNotice(null);
                  try {
                    const res = await fetch(`${API_BASE}/whatsapp/send`, {
                      method: "POST",
                      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
                      body: JSON.stringify({
                        phone,
                        recipient_name: cust?.name,
                        message: generateWhatsAppMessage(),
                        message_type: "statement",
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && data.success) {
                      setWhatsAppNotice({ type: "success", text: "تم إرسال كشف الحساب مباشرة عبر الواتساب!" });
                    } else {
                      setWhatsAppNotice({
                        type: "error",
                        text: data.message || "تعذر الإرسال عبر API — يمكنك استخدام زر wa.me.",
                      });
                    }
                  } catch {
                    setWhatsAppNotice({
                      type: "error",
                      text: "تعذر الاتصال بالخادم — يمكنك استخدام زر wa.me.",
                    });
                  } finally {
                    setSendingWhatsAppApi(false);
                  }
                }}
                className="flex-1 bg-primary hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{sendingWhatsAppApi ? "جاري الإرسال..." : "إرسال مباشر (API)"}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenWhatsAppWeb}
                className="px-3.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="بديل يدوي عبر رابط wa.me"
              >
                <ExternalLink className="w-4 h-4" />
                <span>wa.me</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isPayoutModalOpen && customer && (
        <CustomerPayoutModal
          customer={customer}
          onClose={() => setIsPayoutModalOpen(false)}
          onSuccess={() => fetchStatement()}
        />
      )}
    </div>
  );
}
