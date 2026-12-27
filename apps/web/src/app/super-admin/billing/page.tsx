"use client";

import { useEffect, useState } from "react";
import { 
  ReceiptText, 
  Search, 
  Filter, 
  PlusCircle, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  RefreshCw, 
  CreditCard,
  Building,
  Calendar,
  AlertCircle
} from "lucide-react";
import { 
  superAdminApi, 
  type PlatformInvoiceRecord, 
  type PlatformInvoiceStatus, 
  type PlatformInvoiceGateway,
  type TenantRecord
} from "@/lib/super-admin-api";

export default function BillingPage() {
  const [invoices, setInvoices] = useState<PlatformInvoiceRecord[]>([]);
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [gatewayFilter, setGatewayFilter] = useState<string>("all");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Manual payment form state
  const [paymentForm, setPaymentForm] = useState({
    tenant_id: "",
    amount: "",
    currency: "USD",
    gateway: "bank_transfer" as "bank_transfer" | "cash" | "manual",
    external_reference: "",
    extend_days: 30,
    notes: "",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [invRes, tenantsRes] = await Promise.allSettled([
        superAdminApi.listInvoices(),
        superAdminApi.listTenants({ per_page: 100 }),
      ]);

      if (invRes.status === "fulfilled") {
        const val = invRes.value;
        const list = Array.isArray(val) ? val : (val && "data" in val && Array.isArray(val.data) ? val.data : []);
        setInvoices(list);
      }

      if (tenantsRes.status === "fulfilled") {
        const tVal = tenantsRes.value;
        const tList = Array.isArray(tVal) ? tVal : (tVal && "data" in tVal && Array.isArray(tVal.data) ? tVal.data : []);
        setTenants(tList);
      }
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحميل الفواتير" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.tenant_id || !paymentForm.amount) {
      setToast({ type: "error", message: "يرجى اختيار الشركة وتحديد المبلغ" });
      return;
    }

    setSubmitting(true);
    try {
      await superAdminApi.recordManualPayment({
        tenant_id: Number(paymentForm.tenant_id),
        amount: Number(paymentForm.amount),
        currency: paymentForm.currency,
        gateway: paymentForm.gateway,
        external_reference: paymentForm.external_reference || undefined,
        extend_days: Number(paymentForm.extend_days) || 30,
        notes: paymentForm.notes || undefined,
      });

      setToast({ type: "success", message: "تم تسجيل الدفعة اليدوية وتمديد الاشتراك بنجاح!" });
      setShowModal(false);
      setPaymentForm({
        tenant_id: "",
        amount: "",
        currency: "USD",
        gateway: "bank_transfer",
        external_reference: "",
        extend_days: 30,
        notes: "",
      });
      loadData();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تسجيل الدفعة اليدوية" });
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: PlatformInvoiceStatus) => {
    switch (status) {
      case "paid":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-50 text-green-700 border border-green-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> مدفوعة
          </span>
        );
      case "pending":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" /> معلقة
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
            <XCircle className="w-3.5 h-3.5" /> فشلت
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-gray-50 text-gray-700 border border-gray-200">
            {status}
          </span>
        );
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
      inv.tenant?.name?.toLowerCase().includes(search.toLowerCase()) ||
      inv.notes?.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "all" || inv.status === statusFilter;
    const matchesGateway = gatewayFilter === "all" || inv.gateway === gatewayFilter;

    return matchesSearch && matchesStatus && matchesGateway;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-gray-900 flex items-center gap-3">
            <ReceiptText className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            فواتير واشتراكات المنصة (Billing Ledger)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            سجل شامل بجميع فواتير اشتراكات المستأجرين مع دعم تسجيل الدفعات البنكية واليدوية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={loadData}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            تسجيل دفعة يدوية
          </button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div
          className={`p-4 rounded-xl text-sm font-bold flex items-center justify-between ${
            toast.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-xs underline mr-4">
            إغلاق
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-gray-400 absolute right-3 top-3.5" />
          <input
            type="text"
            placeholder="بحث برقم الفاتورة أو اسم المشترك..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pr-10 pl-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 sm:flex-none px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">كل الحالات</option>
            <option value="paid">مدفوعة</option>
            <option value="pending">معلقة</option>
            <option value="failed">فشلت</option>
          </select>

          <select
            value={gatewayFilter}
            onChange={(e) => setGatewayFilter(e.target.value)}
            className="flex-1 sm:flex-none px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">كل بوابات الدفع</option>
            <option value="stripe">Stripe</option>
            <option value="bank_transfer">تحويل بنكي</option>
            <option value="cash">نقداً</option>
            <option value="manual">يدوي</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-right text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold">
              <tr>
                <th className="p-4">رقم الفاتورة</th>
                <th className="p-4">المشترك</th>
                <th className="p-4">المبلغ</th>
                <th className="p-4">طريقة الدفع</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">الفترة المغطاة</th>
                <th className="p-4">تاريخ السداد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-4 font-mono font-bold text-gray-900">
                    {inv.invoice_number}
                  </td>
                  <td className="p-4">
                    <div className="font-bold text-gray-800">
                      {inv.tenant?.name || `مشترك #${inv.tenant_id}`}
                    </div>
                    {inv.tenant?.subdomain && (
                      <div className="text-xs text-gray-400 font-mono">
                        {inv.tenant.subdomain}.muqtaren.com
                      </div>
                    )}
                  </td>
                  <td className="p-4 font-bold text-gray-900">
                    ${inv.amount.toLocaleString()} <span className="text-xs text-gray-400">{inv.currency}</span>
                  </td>
                  <td className="p-4">
                    <span className="capitalize text-xs font-semibold px-2.5 py-1 bg-gray-100 text-gray-700 rounded-lg">
                      {inv.gateway}
                    </span>
                  </td>
                  <td className="p-4">{getStatusBadge(inv.status)}</td>
                  <td className="p-4 text-xs text-gray-500">
                    {inv.period_start && inv.period_end ? (
                      <span>{inv.period_start.split("T")[0]} إلى {inv.period_end.split("T")[0]}</span>
                    ) : (
                      <span>--</span>
                    )}
                  </td>
                  <td className="p-4 text-xs text-gray-500">
                    {inv.paid_at ? inv.paid_at.split("T")[0] : "--"}
                  </td>
                </tr>
              ))}

              {filteredInvoices.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-gray-400 font-medium">
                    لا توجد فواتير مطابقة لخيارات البحث الحالية.
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    جاري تحميل سجل الفواتير...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 mb-2">تسجيل دفعة يدوية وتمديد الاشتراك</h2>
            <p className="text-gray-500 text-sm mb-6">
              يتم إصدار فاتورة مسددة فترتها ممتدة وتحديث موعد انتهاء اشتراك المشترك تلقائياً.
            </p>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">اختر المشترك *</label>
                <select
                  required
                  value={paymentForm.tenant_id}
                  onChange={(e) => setPaymentForm({ ...paymentForm, tenant_id: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="">-- حدد الشركة المشتركة --</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subdomain})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">المبلغ المدفوع *</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">أيام التمديد</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={paymentForm.extend_days}
                    onChange={(e) => setPaymentForm({ ...paymentForm, extend_days: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">طريقة التحصيل</label>
                  <select
                    value={paymentForm.gateway}
                    onChange={(e) => setPaymentForm({ ...paymentForm, gateway: e.target.value as any })}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  >
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="cash">نقداً (كاش)</option>
                    <option value="manual">تسوية إدارية</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">رقم الإيصال / الحوالة</label>
                  <input
                    type="text"
                    placeholder="مثال: TRX-99214"
                    value={paymentForm.external_reference}
                    onChange={(e) => setPaymentForm({ ...paymentForm, external_reference: e.target.value })}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  placeholder="أي تفاصيل خاصة بالسداد..."
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 text-sm font-bold hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-sm font-bold shadow-sm disabled:opacity-50"
                >
                  {submitting ? "جاري التسجيل..." : "تأكيد الدفع والتمديد"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
