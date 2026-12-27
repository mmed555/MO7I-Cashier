"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { authFetch } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import {
  Building2,
  Phone,
  MapPin,
  FileText,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Wallet,
  ReceiptText,
  Printer,
  ChevronRight,
  Plus,
  ShieldCheck,
} from "lucide-react";
import type { Supplier } from "@/lib/domain-types";

interface LedgerEntry {
  id?: string;
  reference_id?: number;
  date: string;
  type:
    | "opening_balance"
    | "purchase_invoice"
    | "invoice_payment"
    | "supplier_payment"
    | "purchase_return"
    | "digital_wallet_topup"
    | "wallet_topup_payment";
  document_number: string;
  description: string;
  credit: number;
  debit: number;
  balance: number;
}

interface SupplierDetail extends Supplier {
  purchase_invoices?: Array<{
    id: number;
    invoice_number: string;
    invoice_date: string;
    total_amount: number;
    paid_amount: number;
    status?: string;
  }>;
  digital_wallet_topups?: Array<{
    id: number;
    invoice_number: string;
    invoice_date: string;
    amount: number | string;
    commission_discount?: number | string;
    net_cost: number | string;
    paid_amount: number | string;
    remaining_amount: number | string;
    payment_status: string;
    wallet?: { id: number; name: string } | null;
  }>;
  payments?: Array<{
    id: number;
    payment_number: string;
    payment_date: string;
    amount: number;
    payment_method: string;
    safe?: { name?: string; name_ar?: string } | null;
  }>;
}

export default function SupplierProfilePage() {
  const params = useParams();
  const { symbol: currencySymbol } = useStoreCurrency();
  const supplierId = String(params?.id || "");
  const [activeTab, setActiveTab] = useState<"statement" | "invoices" | "payments">("statement");
  const [supplier, setSupplier] = useState<SupplierDetail | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [closingBalance, setClosingBalance] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSupplierData = useCallback(async () => {
    if (!supplierId) return;
    setLoading(true);
    setError(null);
    try {
      const [detailRes, stmtRes] = await Promise.all([
        authFetch(`/api/suppliers/${supplierId}`),
        authFetch(`/api/suppliers/${supplierId}/statement`),
      ]);
      if (!detailRes.ok) {
        setError("تعذر العثور على بيانات هذا المورد.");
        return;
      }
      const detailJson = await detailRes.json();
      const stmtJson = stmtRes.ok ? await stmtRes.json() : null;

      const supData: SupplierDetail | null = detailJson?.data ?? null;
      setSupplier(supData);

      if (stmtJson?.status === "success" && stmtJson.data) {
        const entries = Array.isArray(stmtJson.data.entries) ? (stmtJson.data.entries as LedgerEntry[]) : [];
        setLedgerEntries(entries);
        setClosingBalance(Number(stmtJson.data.closing_balance ?? supData?.current_balance ?? 0));
      } else {
        setLedgerEntries([]);
        setClosingBalance(Number(supData?.current_balance ?? 0));
      }
    } catch {
      setError("حدث خطأ أثناء تحميل كشف حساب المورد.");
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    loadSupplierData();
  }, [loadSupplierData]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white rounded-2xl border border-border animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-44 bg-white rounded-2xl border border-border animate-pulse" />
          <div className="h-44 bg-white rounded-2xl border border-border animate-pulse" />
          <div className="h-44 bg-white rounded-2xl border border-border animate-pulse" />
        </div>
        <div className="h-64 bg-white rounded-2xl border border-border animate-pulse" />
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-border text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-foreground">{error || "المورد غير موجود"}</h2>
        <Link
          href="/admin/suppliers"
          className="inline-flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold"
        >
          العودة إلى دليل الموردين
        </Link>
      </div>
    );
  }

  const currentBal = Number(supplier.current_balance ?? closingBalance ?? 0);
  const openingBal = Number(supplier.opening_balance ?? 0);
  const invoicesCount = supplier.invoices_count ?? supplier.purchase_invoices?.length ?? 0;
  const paymentsCount = supplier.payments_count ?? supplier.payments?.length ?? 0;
  const returnsCount = supplier.returns_count ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/suppliers" className="text-xs text-text-muted hover:text-primary transition-colors">
              دليل الموردين
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">{supplier.name}</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            <span>الملف المالي وكشف الحساب: {supplier.name}</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            كود المورد: {supplier.code}
            {supplier.tax_number ? ` • الرقم الضريبي: ${supplier.tax_number}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/suppliers/payments?supplier_id=${supplier.id}`}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-all"
          >
            <Wallet className="w-4 h-4" />
            <span>صرف دفعة للمورد</span>
          </Link>
          <Link
            href="/admin/purchases/invoices/new"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>فاتورة شراء جديدة</span>
          </Link>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 bg-accent hover:bg-accent/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كشف الحساب</span>
          </button>
        </div>
      </div>

      {/* Supplier Profile Info Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Contact info */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
          <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-2">
            <Building2 className="w-4 h-4 text-primary" />
            <span>بيانات التواصل والمنشأة</span>
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 text-text-muted">
              <Phone className="w-3.5 h-3.5 text-primary" />
              <span className="font-bold text-foreground">{supplier.phone || "غير مسجل"}</span>
            </div>
            <div className="flex items-center gap-2 text-text-muted">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              <span>{supplier.address || "لا يوجد عنوان مسجل"}</span>
            </div>
            <div className="flex items-center gap-2 text-text-muted">
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>ملف ضريبي: {supplier.tax_number || "غير مسجل"}</span>
            </div>
            {supplier.notes && (
              <p className="text-[11px] text-text-muted pt-2 border-t border-border">{supplier.notes}</p>
            )}
          </div>
        </div>

        {/* Balance Status */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">الرصيد القائم الحالي</span>
            {currentBal > 0 ? (
              <div>
                <div className="text-3xl font-black text-rose-600">
                  {formatArNumber(currentBal)}{" "}
                  <span className="text-xs font-normal">{currencySymbol}</span>
                </div>
                <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                  <AlertCircle className="w-3.5 h-3.5" />
                  رصيد دائن (مستحق السداد للمورد)
                </span>
              </div>
            ) : currentBal < 0 ? (
              <div>
                <div className="text-3xl font-black text-primary">
                  {formatArNumber(Math.abs(currentBal))}{" "}
                  <span className="text-xs font-normal">{currencySymbol}</span>
                </div>
                <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full text-xs font-bold bg-[#22C55E]/10 text-primary border border-[#22C55E]/20">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  رصيد مدين (دفعة مقدمة لصالح المنشأة)
                </span>
              </div>
            ) : (
              <div>
                <div className="text-3xl font-black text-slate-700">0.00 {currencySymbol}</div>
                <span className="text-xs text-text-muted block mt-2">الحساب مسوى بالكامل</span>
              </div>
            )}
          </div>

          <div className="text-xs text-text-muted pt-3 border-t border-border mt-3">
            الرصيد الافتتاحي:{" "}
            <span className="font-bold text-foreground">
              {formatArNumber(openingBal)} {currencySymbol}
            </span>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
          <h3 className="font-bold text-xs text-foreground flex items-center gap-2 border-b border-border pb-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span>إحصائيات التعاملات</span>
          </h3>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-accent/40 p-2.5 rounded-xl border border-border">
              <span className="text-text-muted block text-[11px] mb-1">الفواتير</span>
              <span className="font-black text-base text-foreground">{formatArNumber(invoicesCount)}</span>
            </div>
            <div className="bg-accent/40 p-2.5 rounded-xl border border-border">
              <span className="text-text-muted block text-[11px] mb-1">سندات الصرف</span>
              <span className="font-black text-base text-primary">{formatArNumber(paymentsCount)}</span>
            </div>
            <div className="bg-accent/40 p-2.5 rounded-xl border border-border">
              <span className="text-text-muted block text-[11px] mb-1">المرتجعات</span>
              <span className="font-black text-base text-rose-600">{formatArNumber(returnsCount)}</span>
            </div>
          </div>
          <div className="text-[11px] text-text-muted flex items-center gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
            <span>حساب موثق ومتزامن مع الدفاتر المحاسبية</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 text-xs">
        <button
          onClick={() => setActiveTab("statement")}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === "statement"
              ? "bg-primary text-white shadow-sm"
              : "bg-white text-text-muted border border-border hover:bg-accent"
          }`}
        >
          كشف الحساب التراكمي الشامل
        </button>
        <button
          onClick={() => setActiveTab("invoices")}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === "invoices"
              ? "bg-primary text-white shadow-sm"
              : "bg-white text-text-muted border border-border hover:bg-accent"
          }`}
        >
          فواتير المشتريات ({formatArNumber(invoicesCount)})
        </button>
        <button
          onClick={() => setActiveTab("payments")}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === "payments"
              ? "bg-primary text-white shadow-sm"
              : "bg-white text-text-muted border border-border hover:bg-accent"
          }`}
        >
          سندات الصرف النقدية ({formatArNumber(paymentsCount)})
        </button>
      </div>

      {/* Tab Content: Chronological Ledger Statement */}
      {activeTab === "statement" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="p-4 bg-accent/30 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-primary" />
              <h3 className="font-black text-xs text-foreground">كشف حركة الحساب اليومي والتراكمي</h3>
            </div>
            <span className="text-xs font-bold text-text-muted">
              الرصيد الختامي:{" "}
              <span className={`font-black ${closingBalance > 0 ? "text-rose-600" : "text-primary"}`}>
                {formatArNumber(closingBalance)} {currencySymbol}
              </span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-accent/50 text-text-muted font-bold border-b border-border">
                <tr>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">نوع الحركة</th>
                  <th className="py-3 px-4">رقم السند / الفاتورة</th>
                  <th className="py-3 px-4">البيان والشرح</th>
                  <th className="py-3 px-4">له (دائن / زيادة)</th>
                  <th className="py-3 px-4">عليه (مدين / سداد)</th>
                  <th className="py-3 px-4">الرصيد التراكمي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ledgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-text-muted font-bold">
                      لا توجد حركات مسجلة في كشف حساب هذا المورد بعد.
                    </td>
                  </tr>
                ) : (
                  ledgerEntries.map((entry, idx) => (
                    <tr key={entry.id ?? `${entry.type}-${entry.document_number}-${idx}`} className="hover:bg-accent/20 transition-colors">
                      <td className="py-3 px-4 text-text-muted font-mono">{formatArDate(entry.date)}</td>
                      <td className="py-3 px-4">
                        {entry.type === "opening_balance" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            رصيد افتتاحي
                          </span>
                        )}
                        {entry.type === "purchase_invoice" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary">
                            فاتورة شراء
                          </span>
                        )}
                        {(entry.type === "supplier_payment" || entry.type === "invoice_payment") && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#22C55E]/10 text-primary">
                            سند صرف دفعة
                          </span>
                        )}
                        {entry.type === "purchase_return" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600">
                            مرتجع شراء
                          </span>
                        )}
                        {entry.type === "digital_wallet_topup" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/10 text-sky-700">
                            شحن محفظة رقمية
                          </span>
                        )}
                        {entry.type === "wallet_topup_payment" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-700">
                            سداد شحن محفظة
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-foreground">
                        {entry.document_number}
                      </td>
                      <td className="py-3 px-4 text-foreground font-medium">{entry.description}</td>
                      <td className="py-3 px-4 font-bold text-rose-600">
                        {Number(entry.credit) > 0 ? `${formatArNumber(Number(entry.credit))} ${currencySymbol}` : "-"}
                      </td>
                      <td className="py-3 px-4 font-bold text-primary">
                        {Number(entry.debit) > 0 ? `${formatArNumber(Number(entry.debit))} ${currencySymbol}` : "-"}
                      </td>
                      <td className="py-3 px-4 font-black text-foreground">
                        {formatArNumber(Number(entry.balance))} {currencySymbol}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Invoices */}
      {activeTab === "invoices" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
            {supplier.purchase_invoices && supplier.purchase_invoices.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-accent/50 text-text-muted font-bold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">رقم الفاتورة</th>
                      <th className="py-3 px-4">التاريخ</th>
                      <th className="py-3 px-4">الإجمالي</th>
                      <th className="py-3 px-4">المدفوع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {supplier.purchase_invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-accent/20">
                        <td className="py-3 px-4 font-mono font-bold text-primary">{inv.invoice_number}</td>
                        <td className="py-3 px-4 text-text-muted">{formatArDate(inv.invoice_date)}</td>
                        <td className="py-3 px-4 font-black">{formatArNumber(Number(inv.total_amount))} {currencySymbol}</td>
                        <td className="py-3 px-4 font-bold text-primary">{formatArNumber(Number(inv.paid_amount))} {currencySymbol}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-xs text-text-muted text-center space-y-2">
                <ReceiptText className="w-8 h-8 text-primary mx-auto mb-1" />
                <p className="font-bold text-foreground">لا توجد فواتير شراء بضاعة مسجلة لهذا المورد بعد</p>
                <Link
                  href="/admin/purchases/invoices"
                  className="inline-flex items-center gap-1 text-primary font-bold hover:underline mt-2"
                >
                  <span>الانتقال لسجل فواتير المشتريات العام</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {supplier.digital_wallet_topups && supplier.digital_wallet_topups.length > 0 && (
            <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
              <div className="px-4 py-3 bg-sky-50/70 border-b border-border flex items-center justify-between">
                <h3 className="text-xs font-black text-sky-900">
                  فواتير شحن المحافظ والماكينات الرقمية
                </h3>
                <Link
                  href="/admin/digital-services"
                  className="text-[11px] font-bold text-sky-700 hover:underline"
                >
                  إدارة الخدمات الرقمية
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-accent/50 text-text-muted font-bold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">رقم الفاتورة</th>
                      <th className="py-3 px-4">التاريخ</th>
                      <th className="py-3 px-4">المحفظة / الماكينة</th>
                      <th className="py-3 px-4">صافي التكلفة</th>
                      <th className="py-3 px-4">المدفوع</th>
                      <th className="py-3 px-4">المتبقي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {supplier.digital_wallet_topups.map((t) => (
                      <tr key={t.id} className="hover:bg-accent/20">
                        <td className="py-3 px-4 font-mono font-bold text-sky-700">{t.invoice_number}</td>
                        <td className="py-3 px-4 text-text-muted">{formatArDate(t.invoice_date)}</td>
                        <td className="py-3 px-4 font-bold">{t.wallet?.name || "-"}</td>
                        <td className="py-3 px-4 font-black">{formatArNumber(Number(t.net_cost))} {currencySymbol}</td>
                        <td className="py-3 px-4 font-bold text-primary">{formatArNumber(Number(t.paid_amount))} {currencySymbol}</td>
                        <td className="py-3 px-4 font-bold text-rose-600">{formatArNumber(Number(t.remaining_amount))} {currencySymbol}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Payments */}
      {activeTab === "payments" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          {supplier.payments && supplier.payments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-accent/50 text-text-muted font-bold border-b border-border">
                  <tr>
                    <th className="py-3 px-4">رقم السند</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">الخزينة</th>
                    <th className="py-3 px-4">المبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {supplier.payments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-accent/20">
                      <td className="py-3 px-4 font-mono font-bold text-primary">{pay.payment_number}</td>
                      <td className="py-3 px-4 text-text-muted">{formatArDate(pay.payment_date)}</td>
                      <td className="py-3 px-4 font-bold">{pay.safe?.name_ar || pay.safe?.name || "-"}</td>
                      <td className="py-3 px-4 font-black text-primary">{formatArNumber(Number(pay.amount))} {currencySymbol}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-xs text-text-muted text-center space-y-2">
              <Wallet className="w-8 h-8 text-primary mx-auto mb-1" />
              <p className="font-bold text-foreground">لا توجد سندات صرف مسجلة لهذا المورد بعد</p>
              <Link
                href={`/admin/suppliers/payments?supplier_id=${supplier.id}`}
                className="inline-flex items-center gap-1 text-primary font-bold hover:underline mt-2"
              >
                <span>الانتقال لشاشة صرف دفعات الموردين</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
