"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Clock,
  CheckCircle2,
  Printer,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Search,
  Filter,
  CreditCard,
  Building2,
  Smartphone,
  Coins,
  ArrowRightLeft,
  FileText,
  Lock,
  ReceiptText,
  X,
  Send,
  Eye,
  ChevronLeft,
  Check,
  XCircle,
  AlertTriangle
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { authFetch, getStoredUser } from "@/lib/api";
import {
  useStoreCurrency,
  formatCurrency,
  formatArNumber,
  formatArDate,
} from "@/lib/store-currency";

export default function TreasuryPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const storedUser = getStoredUser<{ tenant?: { name?: string } }>();
  const storeName = storedUser?.tenant?.name || "المنشأة التجارية";

  // Navigation Tabs: Core Treasury & Liquidity
  const [activeTab, setActiveTab] = useState<"safes" | "ledger" | "transfers" | "vouchers">("safes");

  // Dashboard Data State
  const [summary, setSummary] = useState<any>({
    cash_in_drawers: 0,
    cash_in_vaults: 0,
    bank_balances: 0,
    wallet_balances: 0,
    petty_cash: 0,
    total_liquidity: 0,
    today_expenses: 0,
    pending_transfers_count: 0,
  });

  const [safes, setSafes] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any>({ voucher_categories: [], expense_categories: [] });
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherType, setVoucherType] = useState<"receipt" | "payment">("receipt");
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [newSafeModalOpen, setNewSafeModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Statement & Printing States
  const [ledgerSafeFilter, setLedgerSafeFilter] = useState<string>("");
  const [printVoucher, setPrintVoucher] = useState<any | null>(null);
  const [printTransfer, setPrintTransfer] = useState<any | null>(null);

  // Transfer Actions & Modal States
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [transferToReject, setTransferToReject] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  // Transfer Filters
  const [transferSearchQuery, setTransferSearchQuery] = useState("");
  const [transferStatusFilter, setTransferStatusFilter] = useState<"all" | "pending" | "completed" | "cancelled">("all");
  const [transferSafeFilter, setTransferSafeFilter] = useState("");
  const [transferDateFilter, setTransferDateFilter] = useState("");

  // Voucher Ledger Filters
  const [voucherSearchQuery, setVoucherSearchQuery] = useState("");
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<"all" | "receipt" | "payment">("all");
  const [voucherSafeFilter, setVoucherSafeFilter] = useState("");
  const [voucherDateFilter, setVoucherDateFilter] = useState("");

  // Voucher Form State
  const [voucherForm, setVoucherForm] = useState({
    safe_id: "",
    amount: "",
    person_name: "",
    payment_method: "cash",
    category_id: "",
    customer_id: "",
    notes: "",
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState({
    from_safe_id: "",
    to_safe_id: "",
    sent_amount: "",
    transfer_type: "intra_branch",
    transfer_fee: "0",
    courier_name: "",
    notes: "",
    auto_confirm: true,
  });

  // New Safe Form State
  const [newSafeForm, setNewSafeForm] = useState({
    code: "",
    name_ar: "",
    type: "pos_drawer",
    opening_balance: "0",
    min_balance_limit: "200",
    max_balance_limit: "5000",
    notes: "",
  });

  // Fetch Dashboard Data
  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [dashRes, catRes, transRes, vouchRes, custRes] = await Promise.all([
        authFetch("/api/treasury/dashboard").then((r) => r.json()),
        authFetch("/api/treasury/categories").then((r) => r.json()),
        authFetch("/api/treasury/transfers").then((r) => r.json()),
        authFetch("/api/treasury/vouchers").then((r) => r.json()),
        authFetch("/api/customers?light=1&per_page=200").then((r) => r.json()).catch(() => null),
      ]);

      if (dashRes.success) {
        setSummary(dashRes.data.summary);
        setSafes(dashRes.data.safes || []);
        setTransactions(dashRes.data.recent_transactions || []);
        if (dashRes.data.safes?.length > 0) {
          if (!voucherForm.safe_id) setVoucherForm((prev) => ({ ...prev, safe_id: dashRes.data.safes[0].id }));
          if (!transferForm.from_safe_id) setTransferForm((prev) => ({ ...prev, from_safe_id: dashRes.data.safes[0].id }));
        }
      }

      if (catRes.success) {
        setCategories(catRes.data);
      }

      if (transRes.success) {
        setTransfers(transRes.data.data || []);
      }

      if (vouchRes.success) {
        setVouchers(vouchRes.data.data || []);
      }

      if (custRes?.status === "success") {
        setCustomers(Array.isArray(custRes.data?.data) ? custRes.data.data : []);
      }
    } catch (err) {
      console.error("Treasury fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchLedger = async (safeId?: string) => {
    try {
      const url = safeId
        ? `/api/treasury/transactions?safe_id=${safeId}`
        : `/api/treasury/transactions`;
      const res = await authFetch(url).then((r) => r.json());
      if (res.success) {
        setTransactions(res.data.data || res.data || []);
      }
    } catch (e) {
      console.error("Ledger fetch error:", e);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Submit Voucher
  const handleVoucherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherForm.amount || parseFloat(voucherForm.amount) <= 0) {
      showToast("error", "يرجى كتابة مبلغ صحيح");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/vouchers", {
        method: "POST",
        body: JSON.stringify({
          ...voucherForm,
          type: voucherType,
          amount: parseFloat(voucherForm.amount),
          category_id: voucherForm.category_id ? parseInt(voucherForm.category_id) : null,
          customer_id: voucherType === "payment" && voucherForm.customer_id ? parseInt(voucherForm.customer_id) : null,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", "تم إنشاء واعتماد السند بنجاح");
        setVoucherModalOpen(false);
        setVoucherForm({
          safe_id: safes[0]?.id || "",
          amount: "",
          person_name: "",
          payment_method: "cash",
          category_id: "",
          customer_id: "",
          notes: "",
        });
        fetchData();
      } else {
        showToast("error", data.message || "فشلت العملية");
      }
    } catch (e) {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Transfer
  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.to_safe_id) {
      showToast("error", "يرجى اختيار الخزينة المستلمة");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/transfers", {
        method: "POST",
        body: JSON.stringify({
          ...transferForm,
          sent_amount: parseFloat(transferForm.sent_amount),
          transfer_fee: parseFloat(transferForm.transfer_fee || "0"),
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", "تم إتمام عملية التحويل المالي بنجاح");
        setTransferModalOpen(false);
        setTransferForm({
          from_safe_id: safes[0]?.id || "",
          to_safe_id: "",
          sent_amount: "",
          transfer_type: "intra_branch",
          transfer_fee: "0",
          courier_name: "",
          notes: "",
          auto_confirm: true,
        });
        fetchData();
      } else {
        showToast("error", data.message || "فشل التحويل");
      }
    } catch (e) {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Confirm Transfer (Dual-Confirmation Workflow)
  const handleConfirmTransfer = async (transferId: number) => {
    if (!confirm("هل أنت متأكد من مطابقة النقدية واستلام مبلغ الحوالة كاملاً في الخزينة المستلمة؟")) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/treasury/transfers/${transferId}/confirm`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم تأكيد استلام الحوالة وإيداعها في رصيد الخزينة المستلمة بنجاح ✅");
        fetchData();
      } else {
        showToast("error", data.message || "فشل تأكيد الاستلام");
      }
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Reject Transfer (Refund and Reversal)
  const handleRejectTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferToReject || !rejectionReason.trim()) {
      showToast("error", "يرجى كتابة سبب رفض الحوالة وتوثيق سبب الإرجاع");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/treasury/transfers/${transferToReject.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: rejectionReason }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم رفض الحوالة واسترجاع المبلغ كاملاً إلى الخزينة المرسلة بنجاح 🔄");
        setRejectModalOpen(false);
        setTransferToReject(null);
        setRejectionReason("");
        fetchData();
      } else {
        showToast("error", data.message || "فشل رفض الحوالة");
      }
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Submit New Safe
  const handleNewSafeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/safes", {
        method: "POST",
        body: JSON.stringify({
          ...newSafeForm,
          opening_balance: parseFloat(newSafeForm.opening_balance || "0"),
          min_balance_limit: parseFloat(newSafeForm.min_balance_limit || "0"),
          max_balance_limit: parseFloat(newSafeForm.max_balance_limit || "0"),
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", "تم إنشاء الحساب/الخزينة بنجاح");
        setNewSafeModalOpen(false);
        setNewSafeForm({
          code: "",
          name_ar: "",
          type: "pos_drawer",
          opening_balance: "0",
          min_balance_limit: "200",
          max_balance_limit: "5000",
          notes: "",
        });
        fetchData();
      } else {
        showToast("error", data.message || "فشل الحفظ");
      }
    } catch (e) {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-xl border flex items-center gap-2 text-xs font-bold transition-all ${
            feedbackMsg.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#0F4C3A]/20"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/20"
          }`}
        >
          {feedbackMsg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {/* Main Header */}
      <div className="bg-white p-5 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-foreground">إدارة الخزينة والسيولة المركزية</h1>
              <p className="text-xs text-text-muted">متابعة أرصدة الخزن والبنوك والمحافظ اللحظية، التحويلات البينية، وسندات القبض والصرف.</p>
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setVoucherType("receipt");
              setVoucherModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-[#ECFDF5] text-[#0A3A2C] hover:bg-[#DCFCE7] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border border-[#BBF7D0]"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>سند توريد (قبض)</span>
          </button>

          <button
            onClick={() => {
              setVoucherType("payment");
              setVoucherModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border border-rose-200"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>سند صرف</span>
          </button>

          <button
            onClick={() => setTransferModalOpen(true)}
            className="flex items-center gap-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border border-blue-200"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>تحويل بين الخزن</span>
          </button>

          <button
            data-tour="treasury-new-safe-btn"
            onClick={() => setNewSafeModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary text-white hover:bg-primary/90 px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة خزينة / حساب</span>
          </button>

          <button
            onClick={fetchData}
            title="تحديث البيانات"
            className="p-2 text-text-muted hover:text-foreground bg-slate-50 border border-border rounded-xl transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-primary" : ""}`} />
          </button>
        </div>
      </div>

      {/* Quick Navigation Cards to Sub-Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          href="/admin/treasury/expenses"
          className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-rose-300 hover:shadow-md transition-all group flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold group-hover:scale-110 transition-transform">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 group-hover:text-rose-600 transition-colors">
                سجل المصروفات النثرية والتشغيلية
              </h3>
              <p className="text-[11px] text-slate-400">إجمالي اليوم: {formatCurrency(summary.today_expenses || 0, currencyCode)}</p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-rose-600 group-hover:-translate-x-1 transition-all" />
        </Link>

        <Link
          href="/admin/treasury/drawer-security"
          className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-amber-300 hover:shadow-md transition-all group flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold group-hover:scale-110 transition-transform">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 group-hover:text-amber-700 transition-colors">
                أمان أدراج الكاشير وطلبات الفكة
              </h3>
              <p className="text-[11px] text-slate-400">سقوف الأمان وإخلاء النقدية والفتح اليدوي</p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-amber-700 group-hover:-translate-x-1 transition-all" />
        </Link>

        <Link
          href="/admin/treasury/shift-closing"
          className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-blue-300 hover:shadow-md transition-all group flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold group-hover:scale-110 transition-transform">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 group-hover:text-blue-700 transition-colors">
                تسوية وإغلاق الوردية (تقرير Z)
              </h3>
              <p className="text-[11px] text-slate-400">نظام العد الأعمى لمطابقة نقدية الدرج</p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:-translate-x-1 transition-all" />
        </Link>
      </div>

      {/* Treasury KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-[#BBF7D0] transition-all">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-bold text-text-muted">أدراج نقاط البيع</span>
            <span className="p-1.5 bg-[#ECFDF5] text-primary rounded-lg">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-24 my-1" />
          ) : (
            <p className="text-lg font-black text-foreground">{formatCurrency(summary.cash_in_drawers, currencyCode)}</p>
          )}
          <span className="text-[10px] text-primary font-bold">الورديات النشطة</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-purple-200 transition-all">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-bold text-text-muted">الخزينة الرئيسية</span>
            <span className="p-1.5 bg-purple-50 text-purple-600 rounded-lg">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-24 my-1" />
          ) : (
            <p className="text-lg font-black text-purple-800">{formatCurrency(summary.cash_in_vaults, currencyCode)}</p>
          )}
          <span className="text-[10px] text-text-muted">الخزينة المركزية للإدارة</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-blue-200 transition-all">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-bold text-text-muted">الحسابات البنكية</span>
            <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-24 my-1" />
          ) : (
            <p className="text-lg font-black text-blue-800">{formatCurrency(summary.bank_balances, currencyCode)}</p>
          )}
          <span className="text-[10px] text-text-muted">حسابات المصارف والبنوك</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-amber-200 transition-all">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-bold text-text-muted">المحافظ الرقمية والدفع</span>
            <span className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <Smartphone className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-24 my-1" />
          ) : (
            <p className="text-lg font-black text-amber-800">{formatCurrency(summary.wallet_balances, currencyCode)}</p>
          )}
          <span className="text-[10px] text-text-muted">المدفوعات الإلكترونية</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs hover:border-indigo-200 transition-all">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-bold text-text-muted">العهد النثرية</span>
            <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-24 my-1" />
          ) : (
            <p className="text-lg font-black text-indigo-800">{formatCurrency(summary.petty_cash, currencyCode)}</p>
          )}
          <span className="text-[10px] text-text-muted">عهد الصيانة والمشتريات</span>
        </div>

        <div className="bg-gradient-to-br from-primary/10 via-primary/5 to-white p-4 rounded-2xl border border-primary/30 shadow-xs">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[11px] font-black text-primary">إجمالي السيولة الكلية</span>
            <span className="p-1.5 bg-primary text-white rounded-lg shadow-xs">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          {isLoading ? (
            <Skeleton className="h-6 w-28 my-1" />
          ) : (
            <p className="text-xl font-black text-primary">{formatCurrency(summary.total_liquidity, currencyCode)}</p>
          )}
          <span className="text-[10px] text-primary/80 font-black">جاهزة للعمليات</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div data-tour="treasury-tabs" className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("safes")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "safes" ? "bg-white text-primary shadow-xs border border-border font-black" : "text-text-muted hover:text-foreground"
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>أرصدة وقنوات الخزن ({safes.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("ledger")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "ledger" ? "bg-white text-primary shadow-xs border border-border font-black" : "text-text-muted hover:text-foreground"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>سجل الحركات التراكمي (Ledger)</span>
        </button>

        <button
          onClick={() => setActiveTab("transfers")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "transfers" ? "bg-white text-primary shadow-xs border border-border font-black" : "text-text-muted hover:text-foreground"
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>التحويلات المالية البينية</span>
          {summary.pending_transfers_count > 0 && (
            <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
              {summary.pending_transfers_count}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("vouchers")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "vouchers" ? "bg-white text-primary shadow-xs border border-border font-black" : "text-text-muted hover:text-foreground"
          }`}
        >
          <ReceiptText className="w-4 h-4" />
          <span>سندات القبض والصرف</span>
        </button>
      </div>

      {/* TAB 1: SAFES GRID */}
      {activeTab === "safes" && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-black text-foreground">قنوات السيولة والخزائن المسجلة</h3>
            <button
              onClick={() => setNewSafeModalOpen(true)}
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> إضافة خزينة جديدة
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">الكود</th>
                  <th className="p-3.5">اسم الخزينة / الحساب</th>
                  <th className="p-3.5">النوع</th>
                  <th className="p-3.5">الفرع</th>
                  <th className="p-3.5">الرصيد اللحظي الحالي</th>
                  <th className="p-3.5">سقف الأمان (Safe-Drop)</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5 text-center">إجراءات سريعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {isLoading ? (
                  <TableSkeleton columns={8} rows={5} />
                ) : safes.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon={Wallet}
                        title="لا توجد خزائن بعد"
                        description="أنشئ أول خزينة أو قناة سيولة (نقدي، شبكة، آجل) لربط المبيعات والمصروفات بالرصيد اللحظي."
                        actionLabel="إضافة خزينة"
                        onAction={() => setNewSafeModalOpen(true)}
                      />
                    </td>
                  </tr>
                ) : (
                  safes.map((safe) => (
                  <tr key={safe.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-foreground">{safe.code}</td>
                    <td className="p-3.5 font-bold text-foreground flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#22C55E]"></span>
                      {safe.name_ar}
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 font-bold text-[11px]">
                        {safe.type === "pos_drawer" && "درج كاشير"}
                        {safe.type === "main_safe" && "خزينة رئيسية"}
                        {safe.type === "bank_account" && "حساب بنكي"}
                        {safe.type === "digital_wallet" && "محفظة رقمية"}
                        {safe.type === "petty_cash" && "عهدة نثرية"}
                      </span>
                    </td>
                    <td className="p-3.5 text-text-muted">{safe.branch_name}</td>
                    <td className="p-3.5 font-black text-sm text-foreground">
                      {formatCurrency(safe.current_balance, safe.currency_code || currencyCode)}
                    </td>
                    <td className="p-3.5 text-text-muted font-mono">
                      {formatCurrency(safe.max_balance_limit, safe.currency_code || currencyCode)}
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                        {safe.status === "active" ? "نشطة ومتاحة" : "موقوفة"}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setLedgerSafeFilter(String(safe.id));
                            setActiveTab("ledger");
                            fetchLedger(String(safe.id));
                          }}
                          className="px-2 py-1 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 font-bold text-[11px] cursor-pointer flex items-center gap-1"
                          title="عرض كشف حساب هذه الخزينة"
                        >
                          <FileText className="w-3 h-3" />
                          كشف حساب
                        </button>
                        <button
                          onClick={() => {
                            setTransferForm((prev) => ({ ...prev, from_safe_id: safe.id }));
                            setTransferModalOpen(true);
                          }}
                          className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 font-bold text-[11px] cursor-pointer"
                        >
                          تحويل
                        </button>
                        <button
                          onClick={() => {
                            setVoucherForm((prev) => ({ ...prev, safe_id: safe.id }));
                            setVoucherType("receipt");
                            setVoucherModalOpen(true);
                          }}
                          className="px-2 py-1 bg-[#ECFDF5] text-[#0A3A2C] rounded-lg hover:bg-[#DCFCE7] font-bold text-[11px] cursor-pointer"
                        >
                          توريد
                        </button>
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: LEDGER */}
      {activeTab === "ledger" && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-foreground">سجل حركات الخزينة التراكمي (Audit Ledger)</h3>
              <p className="text-[11px] text-text-muted mt-0.5">
                متابعة حركة السيولة والتدفقات النقدية اللحظية وحساب الرصيد التراكمي بعد كل عملية.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={ledgerSafeFilter}
                onChange={(e) => {
                  setLedgerSafeFilter(e.target.value);
                  fetchLedger(e.target.value);
                }}
                className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
              >
                <option value="">جميع الخزن والحسابات</option>
                {safes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name_ar} ({s.code})
                  </option>
                ))}
              </select>

              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="طباعة كشف الحساب الحالي"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة كشف الحساب
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">رقم الحركة</th>
                  <th className="p-3.5">التاريخ والوقت</th>
                  <th className="p-3.5">الخزينة</th>
                  <th className="p-3.5">نوع الحركة</th>
                  <th className="p-3.5">المبلغ</th>
                  <th className="p-3.5">الرصيد قبل</th>
                  <th className="p-3.5">الرصيد بعد</th>
                  <th className="p-3.5">البيان والشرح</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-text-muted">
                      لا توجد حركات مالية مسجلة بعد
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-3.5 font-mono font-bold">{tx.transaction_number}</td>
                      <td className="p-3.5 font-mono text-text-muted">
                        {formatArDate(tx.created_at, true)}
                      </td>
                      <td className="p-3.5 font-bold text-foreground">{tx.safe?.name_ar || "-"}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            tx.type === "debit"
                              ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {tx.type === "debit" ? "وارد (+)" : "منصرف (-)"} ({tx.transaction_type})
                        </span>
                      </td>
                      <td className={`p-3.5 font-black ${tx.type === "debit" ? "text-primary" : "text-red-600"}`}>
                        {formatCurrency(tx.amount, currencyCode)}
                      </td>
                      <td className="p-3.5 font-mono text-text-muted">{formatCurrency(tx.balance_before, currencyCode)}</td>
                      <td className="p-3.5 font-mono font-bold text-foreground">
                        {formatCurrency(tx.balance_after, currencyCode)}
                      </td>
                      <td className="p-3.5 text-text-muted max-w-xs truncate">{tx.description}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TRANSFERS */}
      {activeTab === "transfers" && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden space-y-4">
          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-foreground">التحويلات المالية بين الخزائن والحسابات (Safe-to-Safe Transfers)</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-200">
                  نظام الأمان المزدوج
                </span>
              </div>
              <p className="text-[11px] text-text-muted mt-0.5">
                تأمين حركة السيولة بين الخزن، فحص الرصيد الفوري، تأكيد الاستلام المباشر، أو رفض ورد الحوالة تلقائياً.
              </p>
            </div>
            <button
              onClick={() => setTransferModalOpen(true)}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 transition-all"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>+ تحويل مالي جديد</span>
            </button>
          </div>

          {/* Transfers Filter Toolbar (Module 11-C Spec) */}
          <div className="px-4 flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-text-muted absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث برقم الحوالة، المندوب، البيان، أو سبب الرفض..."
                value={transferSearchQuery}
                onChange={(e) => setTransferSearchQuery(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl pr-8 pl-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={transferStatusFilter}
              onChange={(e) => setTransferStatusFilter(e.target.value as any)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            >
              <option value="all">جميع الحالات</option>
              <option value="pending">🟡 قيد الانتظار (تحتاج تأكيد استلام)</option>
              <option value="completed">🟢 مكتملة ومودعة بالخزينة</option>
              <option value="cancelled">🔴 مرفوضة ومردودة</option>
            </select>

            <select
              value={transferSafeFilter}
              onChange={(e) => setTransferSafeFilter(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            >
              <option value="">جميع الخزن (مرسل أو مستلم)</option>
              {safes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_ar}
                </option>
              ))}
            </select>

            <input
              type="date"
              dir="ltr"
              lang="en"
              value={transferDateFilter}
              onChange={(e) => setTransferDateFilter(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            />

            {(transferSearchQuery || transferStatusFilter !== "all" || transferSafeFilter || transferDateFilter) && (
              <button
                onClick={() => {
                  setTransferSearchQuery("");
                  setTransferStatusFilter("all");
                  setTransferSafeFilter("");
                  setTransferDateFilter("");
                }}
                className="text-primary hover:underline font-bold px-2 py-1 cursor-pointer"
              >
                إلغاء الفلاتر
              </button>
            )}
          </div>

          {/* Transfers Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">رقم الحوالة</th>
                  <th className="p-3.5">تاريخ ووقت الإنشاء</th>
                  <th className="p-3.5">من خزينة (المصدر)</th>
                  <th className="p-3.5">إلى خزينة (المستلم)</th>
                  <th className="p-3.5">المبلغ والرسوم</th>
                  <th className="p-3.5">منشئ التحويل</th>
                  <th className="p-3.5">المندوب ومؤكد الاستلام</th>
                  <th className="p-3.5">حالة الحوالة</th>
                  <th className="p-3.5 text-center">الإجراءات والاعتماد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {(() => {
                  const filtered = transfers.filter((tr) => {
                    const q = transferSearchQuery.toLowerCase();
                    const matchesSearch =
                      !transferSearchQuery ||
                      tr.transfer_number?.toLowerCase().includes(q) ||
                      tr.courier_name?.toLowerCase().includes(q) ||
                      tr.notes?.toLowerCase().includes(q) ||
                      tr.rejection_reason?.toLowerCase().includes(q) ||
                      tr.from_safe?.name_ar?.toLowerCase().includes(q) ||
                      tr.to_safe?.name_ar?.toLowerCase().includes(q);
                    const matchesStatus = transferStatusFilter === "all" || tr.status === transferStatusFilter;
                    const matchesSafe =
                      !transferSafeFilter ||
                      String(tr.from_safe_id) === String(transferSafeFilter) ||
                      String(tr.to_safe_id) === String(transferSafeFilter);
                    const matchesDate = !transferDateFilter || tr.created_at?.startsWith(transferDateFilter);
                    return matchesSearch && matchesStatus && matchesSafe && matchesDate;
                  });

                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-text-muted">
                          لا توجد حوالات بينية مطابقة لمعايير البحث
                        </td>
                      </tr>
                    );
                  }

                  return filtered.map((tr) => (
                    <tr key={tr.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-3.5 font-mono font-bold">
                        <div className="flex flex-col gap-1">
                          <span className="text-slate-900">{tr.transfer_number}</span>
                          <span className="text-[10px] text-text-muted font-normal">
                            {tr.transfer_type === "intra_branch"
                              ? "داخلي بالفرع"
                              : tr.transfer_type === "bank_deposit"
                              ? "إيداع بنكي"
                              : tr.transfer_type === "bank_withdrawal"
                              ? "سحب بنكي"
                              : tr.transfer_type === "wallet_transfer"
                              ? "محفظة رقمية"
                              : "بين الفروع"}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono text-text-muted">
                        <div>{formatArDate(tr.created_at, true)}</div>
                      </td>
                      <td className="p-3.5 font-bold text-red-700">
                        <div className="flex items-center gap-1">
                          <span>{tr.from_safe?.name_ar || tr.from_safe_id}</span>
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-[#0A3A2C]">
                        <div className="flex items-center gap-1">
                          <span>{tr.to_safe?.name_ar || tr.to_safe_id}</span>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-black text-sm text-foreground">
                          {formatCurrency(tr.sent_amount, currencyCode)}
                        </div>
                        {Number(tr.transfer_fee) > 0 && (
                          <div className="text-[10px] text-text-muted font-bold">
                            + رسوم: {formatCurrency(tr.transfer_fee, currencyCode)}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-text-muted font-bold">
                        {tr.creator?.name || "مسؤول الخزينة"}
                      </td>
                      <td className="p-3.5 text-xs text-text-muted">
                        <div className="font-bold text-foreground">{tr.courier_name || "تحويل داخلي مباشر"}</div>
                        {tr.confirmer?.name && (
                          <div className="text-[10px] text-[#0A3A2C] mt-0.5">
                            أكد الاستلام: {tr.confirmer.name}
                          </div>
                        )}
                        {tr.confirmed_at && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            {formatArDate(tr.confirmed_at, true)}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              tr.status === "completed"
                                ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                                : tr.status === "pending"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-red-50 text-red-700 border border-red-200"
                            }`}
                          >
                            {tr.status === "completed"
                              ? "مكتملة ومودعة ✅"
                              : tr.status === "pending"
                              ? "قيد الانتظار ⏳"
                              : "مرفوضة ومردودة ❌"}
                          </span>
                          {tr.status === "cancelled" && tr.rejection_reason && (
                            <span className="text-[10px] text-red-600 bg-red-50/50 p-1 rounded border border-red-100 max-w-[140px] truncate" title={tr.rejection_reason}>
                              السبب: {tr.rejection_reason}
                            </span>
                          )}
                          {tr.notes && (
                            <span className="text-[10px] text-slate-400 max-w-[140px] truncate" title={tr.notes}>
                              {tr.notes}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {/* Dual-Confirmation Actions for Pending Transfers */}
                          {tr.status === "pending" && (
                            <>
                              <button
                                onClick={() => handleConfirmTransfer(tr.id)}
                                disabled={submitting}
                                className="px-2.5 py-1 bg-primary hover:bg-[#0A3A2C] text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                                title="تأكيد ومطابقة استلام المبلغ في الخزينة المستلمة"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>تأكيد الاستلام</span>
                              </button>
                              <button
                                onClick={() => {
                                  setTransferToReject(tr);
                                  setRejectionReason("");
                                  setRejectModalOpen(true);
                                }}
                                disabled={submitting}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                                title="رفض الحوالة واسترداد المبلغ للخزينة المرسلة"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            </>
                          )}

                          {/* Print Transfer Receipt */}
                          <button
                            onClick={() => setPrintTransfer(tr)}
                            className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="معاينة وطباعة إيصال الحوالة"
                          >
                            <Printer className="w-3.5 h-3.5 text-primary" />
                            <span>طباعة</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: VOUCHERS */}
      {activeTab === "vouchers" && (
        <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden space-y-4">
          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-foreground">سندات القبض والصرف المعتمدة (Vouchers Ledger)</h3>
              <p className="text-[11px] text-text-muted mt-0.5">
                توثيق كامل لكافة حركات الإيداع والسحب اليدوي من الخزن ومطابقتها دفترياً.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setVoucherType("receipt");
                  setVoucherModalOpen(true);
                }}
                className="px-3.5 py-2 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 transition-all"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>+ سند توريد (إيداع)</span>
              </button>
              <button
                onClick={() => {
                  setVoucherType("payment");
                  setVoucherModalOpen(true);
                }}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 transition-all"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>- سند صرف (سحب)</span>
              </button>
            </div>
          </div>

          {/* Vouchers Filter Bar (Module 11-D Spec) */}
          <div className="px-4 flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-text-muted absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث برقم السند، الطرف المستلم/المودع، أو البيان..."
                value={voucherSearchQuery}
                onChange={(e) => setVoucherSearchQuery(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl pr-8 pl-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={voucherTypeFilter}
              onChange={(e) => setVoucherTypeFilter(e.target.value as any)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            >
              <option value="all">جميع أنواع السندات</option>
              <option value="receipt">سندات قبض وتوريد (وارد)</option>
              <option value="payment">سندات صرف وسحب (منصرف)</option>
            </select>

            <select
              value={voucherSafeFilter}
              onChange={(e) => setVoucherSafeFilter(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            >
              <option value="">جميع الخزن</option>
              {safes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_ar}
                </option>
              ))}
            </select>

            <input
              type="date"
              dir="ltr"
              lang="en"
              value={voucherDateFilter}
              onChange={(e) => setVoucherDateFilter(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-primary"
            />

            {(voucherSearchQuery || voucherTypeFilter !== "all" || voucherSafeFilter || voucherDateFilter) && (
              <button
                onClick={() => {
                  setVoucherSearchQuery("");
                  setVoucherTypeFilter("all");
                  setVoucherSafeFilter("");
                  setVoucherDateFilter("");
                }}
                className="text-primary hover:underline font-bold px-2 py-1 cursor-pointer"
              >
                إلغاء الفلاتر
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
                <tr>
                  <th className="p-3.5">رقم السند</th>
                  <th className="p-3.5">النوع</th>
                  <th className="p-3.5">الخزينة المعنية</th>
                  <th className="p-3.5">المبلغ</th>
                  <th className="p-3.5">الطرف المستفيد / المسلم</th>
                  <th className="p-3.5">طريقة الدفع</th>
                  <th className="p-3.5">البيان</th>
                  <th className="p-3.5 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {vouchers
                  .filter((v) => {
                    const matchesSearch =
                      voucherSearchQuery === "" ||
                      v.voucher_number?.toLowerCase().includes(voucherSearchQuery.toLowerCase()) ||
                      v.person_name?.toLowerCase().includes(voucherSearchQuery.toLowerCase()) ||
                      v.notes?.toLowerCase().includes(voucherSearchQuery.toLowerCase());
                    const matchesType = voucherTypeFilter === "all" || v.type === voucherTypeFilter;
                    const matchesSafe = voucherSafeFilter === "" || String(v.safe_id) === String(voucherSafeFilter);
                    const matchesDate = voucherDateFilter === "" || v.created_at?.startsWith(voucherDateFilter);
                    return matchesSearch && matchesType && matchesSafe && matchesDate;
                  })
                  .length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-text-muted">
                      لا توجد سندات مطابقة لمعايير البحث
                    </td>
                  </tr>
                ) : (
                  vouchers
                    .filter((v) => {
                      const matchesSearch =
                        voucherSearchQuery === "" ||
                        v.voucher_number?.toLowerCase().includes(voucherSearchQuery.toLowerCase()) ||
                        v.person_name?.toLowerCase().includes(voucherSearchQuery.toLowerCase()) ||
                        v.notes?.toLowerCase().includes(voucherSearchQuery.toLowerCase());
                      const matchesType = voucherTypeFilter === "all" || v.type === voucherTypeFilter;
                      const matchesSafe = voucherSafeFilter === "" || String(v.safe_id) === String(voucherSafeFilter);
                      const matchesDate = voucherDateFilter === "" || v.created_at?.startsWith(voucherDateFilter);
                      return matchesSearch && matchesType && matchesSafe && matchesDate;
                    })
                    .map((v) => (
                      <tr key={v.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="p-3.5 font-mono font-bold">{v.voucher_number}</td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              v.type === "receipt"
                                ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                                : "bg-red-50 text-red-700 border border-red-200"
                            }`}
                          >
                            {v.type === "receipt" ? "سند قبض" : "سند صرف"}
                          </span>
                        </td>
                        <td className="p-3.5 font-bold text-foreground">{v.safe?.name_ar}</td>
                        <td className={`p-3.5 font-black text-sm ${v.type === "receipt" ? "text-primary" : "text-red-600"}`}>
                          {formatCurrency(v.amount, currencyCode)}
                        </td>
                        <td className="p-3.5 font-bold">{v.person_name}</td>
                        <td className="p-3.5">
                          {v.category?.name_ar && (
                            <span className="inline-block text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold mb-1">
                              {v.category.name_ar}
                            </span>
                          )}
                          <div className="text-text-muted text-[11px]">
                            {v.payment_method === "cash"
                              ? "نقداً (كاش)"
                              : v.payment_method === "bank_transfer"
                              ? "تحويل بنكي"
                              : v.payment_method === "electronic_wallet"
                              ? "محفظة رقمية"
                              : v.payment_method === "cheque"
                              ? "شيك"
                              : v.payment_method}
                          </div>
                        </td>
                        <td className="p-3.5 text-text-muted max-w-xs truncate">{v.notes}</td>
                        <td className="p-3.5 text-center">
                          <button
                            onClick={() => setPrintVoucher(v)}
                            className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 mx-auto cursor-pointer transition-colors"
                            title="طباعة إيصال رسمي للسند"
                          >
                            <Printer className="w-3.5 h-3.5 text-primary" />
                            <span>طباعة</span>
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: VOUCHER (RECEIPT / PAYMENT) */}
      {voucherModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className={`p-5 flex items-center justify-between border-b ${voucherType === "receipt" ? "bg-[#ECFDF5] text-[#052E1C] border-[#DCFCE7]" : "bg-red-50 text-red-900 border-red-100"}`}>
              <div className="flex items-center gap-2">
                {voucherType === "receipt" ? <ArrowDownLeft className="w-5 h-5 text-primary" /> : <ArrowUpRight className="w-5 h-5 text-red-600" />}
                <h3 className="font-black text-sm">
                  {voucherType === "receipt" ? "إصدار سند قبض / توريد نقدية إلى الخزينة" : "إصدار سند صرف نقدية من الخزينة"}
                </h3>
              </div>
              <button onClick={() => setVoucherModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Safe selection & balance check */}
            {(() => {
              const selectedVoucherSafe = safes.find((s) => String(s.id) === String(voucherForm.safe_id));
              const voucherSafeBal = parseFloat(selectedVoucherSafe?.current_balance || "0");
              const voucherAmountVal = parseFloat(voucherForm.amount) || 0;
              const isBankOverdraft = selectedVoucherSafe?.type === "bank_account" && selectedVoucherSafe?.allow_overdraft;
              const isOverdraftViolation =
                voucherType === "payment" && voucherAmountVal > 0 && voucherAmountVal > voucherSafeBal && !isBankOverdraft;

              return (
                <form onSubmit={handleVoucherSubmit} className="p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">الخزينة المعنية بالحركة</label>
                    <select
                      value={voucherForm.safe_id}
                      onChange={(e) => setVoucherForm({ ...voucherForm, safe_id: e.target.value })}
                      required
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                    >
                      {safes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name_ar} (الرصيد المتاح: {formatCurrency(s.current_balance, currencyCode)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Read-Only Available Balance Box (Module 11-D Spec) */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs font-bold">
                    <div>
                      <span className="text-slate-500 block text-[10px]">الرصيد اللحظي الحالي بالخزينة:</span>
                      <span className="text-sm font-black text-slate-800 font-mono">
                        {formatCurrency(voucherSafeBal, currencyCode)}
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] text-slate-700 font-bold">
                      {selectedVoucherSafe?.type === "pos_drawer" && "درج كاشير"}
                      {selectedVoucherSafe?.type === "main_safe" && "خزينة رئيسية"}
                      {selectedVoucherSafe?.type === "bank_account" &&
                        (isBankOverdraft ? "حساب بنكي (سحب مكشوف متاح)" : "حساب بنكي")}
                      {selectedVoucherSafe?.type === "digital_wallet" && "محفظة رقمية"}
                      {selectedVoucherSafe?.type === "petty_cash" && "عهدة نثرية"}
                    </span>
                  </div>

                  {/* Negative Guard Pulsing Alert Banner (Module 11-D Spec) */}
                  {isOverdraftViolation && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2 animate-in shake">
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span>
                        🚫 خطأ: رصيد الخزينة الحالي لا يكفي لإتمام هذه العملية! (الرصيد المتاح: {formatCurrency(voucherSafeBal, currencyCode)} | المبلغ المطلوب سحبه: {formatCurrency(voucherAmountVal, currencyCode)}).
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">المبلغ المطلوب ({symbol})</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        placeholder="0.00"
                        value={voucherForm.amount}
                        onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-sm font-black text-foreground focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">طريقة الدفع</label>
                      <select
                        value={voucherForm.payment_method}
                        onChange={(e) => setVoucherForm({ ...voucherForm, payment_method: e.target.value })}
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                      >
                        <option value="cash">نقداً (كاش)</option>
                        <option value="bank_transfer">تحويل بنكي</option>
                        <option value="electronic_wallet">محفظة رقمية (دفع إلكتروني)</option>
                        <option value="cheque">شيك مصرفي</option>
                      </select>
                    </div>
                  </div>

                  {voucherType === "payment" && (
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">
                        ربط بعميل (اختياري — لصرف رصيد دائن وتحديث كشف الحساب)
                      </label>
                      <select
                        value={voucherForm.customer_id}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          const selectedCustomer = customers.find((c) => String(c.id) === selectedId);
                          setVoucherForm((prev) => ({
                            ...prev,
                            customer_id: selectedId,
                            person_name: selectedCustomer ? selectedCustomer.name : prev.person_name,
                          }));
                        }}
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">-- غير مرتبط بعميل (صرف عام) --</option>
                        {customers.map((c) => {
                          const bal = Number(c.current_balance) || 0;
                          const balLabel =
                            bal < 0
                              ? `دائن له ${formatCurrency(Math.abs(bal), currencyCode)}`
                              : bal > 0
                              ? `مدين عليه ${formatCurrency(bal, currencyCode)}`
                              : "متزن";
                          return (
                            <option key={c.id} value={c.id}>
                              {c.name} ({balLabel})
                            </option>
                          );
                        })}
                      </select>
                      {voucherForm.customer_id && (() => {
                        const selectedCustomer = customers.find((c) => String(c.id) === String(voucherForm.customer_id));
                        if (!selectedCustomer) return null;
                        const bal = Number(selectedCustomer.current_balance) || 0;
                        return (
                          <p className={`mt-1 text-[11px] font-bold ${bal < 0 ? "text-[#0A3A2C]" : "text-amber-700"}`}>
                            {bal < 0
                              ? `الرصيد الدائن المتاح للعميل: ${formatCurrency(Math.abs(bal), currencyCode)} — سيتم تحديث كشف الحساب والقيد المحاسبي تلقائياً.`
                              : `تنبيه: لا يوجد رصيد دائن للعميل حالياً (الرصيد الحالي: ${formatCurrency(bal, currencyCode)}).`}
                          </p>
                        );
                      })()}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      {voucherType === "receipt" ? "يُستلم من (الاسم / الجهة)" : "يُصرف إلى (الاسم / الجهة)"}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="اسم الشخص أو الشركة..."
                      value={voucherForm.person_name}
                      onChange={(e) => setVoucherForm({ ...voucherForm, person_name: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      البند والتصنيف {voucherType === "receipt" ? "(بنود التوريد)" : "(بنود الصرف)"}
                    </label>
                    <select
                      value={voucherForm.category_id}
                      onChange={(e) => setVoucherForm({ ...voucherForm, category_id: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="">-- اختياري: اختر تصنيف الحركة --</option>
                      {categories.voucher_categories
                        ?.filter((cat: any) =>
                          voucherType === "receipt"
                            ? cat.type === "deposit" || cat.type === "both"
                            : cat.type === "withdrawal" || cat.type === "both"
                        )
                        .map((cat: any) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name_ar}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">ملاحظات وبيان المعاملة</label>
                    <textarea
                      rows={2}
                      placeholder="سبب السند أو تفاصيل إضافية..."
                      value={voucherForm.notes}
                      onChange={(e) => setVoucherForm({ ...voucherForm, notes: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                    ></textarea>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => setVoucherModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || isOverdraftViolation}
                      className={`px-5 py-2 rounded-xl text-xs font-black text-white shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        voucherType === "receipt" ? "bg-primary hover:bg-[#0A3A2C]" : "bg-red-600 hover:bg-red-700"
                      }`}
                    >
                      {submitting ? "جاري الحفظ..." : isOverdraftViolation ? "الرصيد لا يكفي" : "اعتماد وترحيل السند فوراً"}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 2: TRANSFER BETWEEN SAFES */}
      {transferModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-blue-50 text-blue-900 border-blue-100">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-blue-600" />
                <h3 className="font-black text-sm">تحويل مالي بين الخزائن والحسابات</h3>
              </div>
              <button onClick={() => setTransferModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const selectedFromSafe = safes.find((s) => String(s.id) === String(transferForm.from_safe_id));
              const transferFromSafeBal = selectedFromSafe ? Number(selectedFromSafe.current_balance) : 0;
              const transferTotalReq = (parseFloat(transferForm.sent_amount || "0") || 0) + (parseFloat(transferForm.transfer_fee || "0") || 0);
              const isTransferBankOverdraft = selectedFromSafe?.type === "bank_account" && selectedFromSafe?.allow_overdraft;
              const isTransferOverdraftViolation = !isTransferBankOverdraft && transferTotalReq > 0 && transferTotalReq > transferFromSafeBal;

              return (
                <form onSubmit={handleTransferSubmit} className="p-5 space-y-4">
                  {/* Source Safe Live Balance Indicator */}
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between text-xs font-bold text-blue-900">
                    <div className="flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-blue-600" />
                      <span>الرصيد المتاح بالخزينة المصدر:</span>
                    </div>
                    <div className="font-mono text-sm text-blue-800 font-black">
                      {formatCurrency(transferFromSafeBal, currencyCode)}
                    </div>
                  </div>

                  {/* Overdraft Alert Banner */}
                  {isTransferOverdraftViolation && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2 animate-in shake">
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span>
                        🚫 خطأ: رصيد الخزينة المصدر لا يكفي لتغطية مبلغ التحويل والرسوم! (المتاح: {formatCurrency(transferFromSafeBal, currencyCode)} | الإجمالي المطلوب: {formatCurrency(transferTotalReq, currencyCode)}).
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">الخزينة المحول منها (المصدر)</label>
                      <select
                        value={transferForm.from_safe_id}
                        onChange={(e) => setTransferForm({ ...transferForm, from_safe_id: e.target.value })}
                        required
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                      >
                        {safes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name_ar} (المتاح: {formatCurrency(s.current_balance, currencyCode)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">الخزينة المحول إليها (الهدف)</label>
                      <select
                        value={transferForm.to_safe_id}
                        onChange={(e) => setTransferForm({ ...transferForm, to_safe_id: e.target.value })}
                        required
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">-- اختر الخزينة المستلمة --</option>
                        {safes
                          .filter((s) => s.id !== parseInt(transferForm.from_safe_id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name_ar}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">نوع المعاملة والتحويل</label>
                    <select
                      value={transferForm.transfer_type}
                      onChange={(e) => setTransferForm({ ...transferForm, transfer_type: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="intra_branch">تحويل داخلي (بين خزن وأدراج الفرع)</option>
                      <option value="bank_deposit">إيداع نقدي بالبنك (من خزينة لحساب بنكي)</option>
                      <option value="bank_withdrawal">سحب من البنك (من حساب بنكي لخزينة)</option>
                      <option value="wallet_transfer">تحويل محفظة رقمية</option>
                      <option value="inter_branch">تحويل بين الفروع</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">المبلغ المراد تحويله ({symbol})</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        placeholder="0.00"
                        value={transferForm.sent_amount}
                        onChange={(e) => setTransferForm({ ...transferForm, sent_amount: e.target.value })}
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-sm font-black text-foreground focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">رسوم التحويل والنقل إن وجدت</label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={transferForm.transfer_fee}
                        onChange={(e) => setTransferForm({ ...transferForm, transfer_fee: e.target.value })}
                        className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">اسم مندوب النقل أو الموظف الحامل للنقدية</label>
                    <input
                      type="text"
                      placeholder="اسم الموظف حامل النقدية (اختياري)..."
                      value={transferForm.courier_name}
                      onChange={(e) => setTransferForm({ ...transferForm, courier_name: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">ملاحظات وتفاصيل التحويل</label>
                    <textarea
                      rows={2}
                      placeholder="سبب التحويل أو تعليمات إضافية..."
                      value={transferForm.notes}
                      onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                      className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                    ></textarea>
                  </div>

                  <div className="flex items-center gap-2 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                    <input
                      type="checkbox"
                      id="autoConfirm"
                      checked={transferForm.auto_confirm}
                      onChange={(e) => setTransferForm({ ...transferForm, auto_confirm: e.target.checked })}
                      className="rounded text-primary focus:ring-primary"
                    />
                    <label htmlFor="autoConfirm" className="text-xs font-bold text-blue-900 cursor-pointer">
                      تأكيد واستلام فوري مباشر (داخل نفس الفرع)
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => setTransferModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || isTransferOverdraftViolation}
                      className="px-5 py-2 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting ? "جاري التنفيذ..." : isTransferOverdraftViolation ? "الرصيد لا يكفي" : "إتمام التحويل المالي"}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 3: NEW SAFE / ACCOUNT */}
      {newSafeModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-gray-50 border-border">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" />
                <h3 className="font-black text-sm">إضافة قناة سيولة أو خزينة جديدة</h3>
              </div>
              <button onClick={() => setNewSafeModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleNewSafeSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">كود الخزينة (فريد)</label>
                  <input
                    type="text"
                    required
                    placeholder="SAFE-POS-02..."
                    value={newSafeForm.code}
                    onChange={(e) => setNewSafeForm({ ...newSafeForm, code: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">نوع الخزينة</label>
                  <select
                    value={newSafeForm.type}
                    onChange={(e) => setNewSafeForm({ ...newSafeForm, type: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="pos_drawer">درج كاشير (POS Drawer)</option>
                    <option value="main_safe">خزينة رئيسية (Main Safe)</option>
                    <option value="bank_account">حساب بنكي (Bank Account)</option>
                    <option value="digital_wallet">محفظة رقمية (Digital Wallet)</option>
                    <option value="petty_cash">عهدة نثرية (Petty Cash)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الخزينة بالعربية</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: درج كاشير 2، الحساب البنكي الرئيسي..."
                  value={newSafeForm.name_ar}
                  onChange={(e) => setNewSafeForm({ ...newSafeForm, name_ar: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">الرصيد الافتتاحي</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newSafeForm.opening_balance}
                    onChange={(e) => setNewSafeForm({ ...newSafeForm, opening_balance: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">حد الأمان الأدنى</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newSafeForm.min_balance_limit}
                    onChange={(e) => setNewSafeForm({ ...newSafeForm, min_balance_limit: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">سقف الأمان (Drop)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newSafeForm.max_balance_limit}
                    onChange={(e) => setNewSafeForm({ ...newSafeForm, max_balance_limit: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  placeholder="ملاحظات اختيارية..."
                  value={newSafeForm.notes}
                  onChange={(e) => setNewSafeForm({ ...newSafeForm, notes: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setNewSafeModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-primary text-white hover:bg-primary/90 shadow-md transition-all cursor-pointer"
                >
                  {submitting ? "جاري الحفظ..." : "حفظ الخزينة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE VOUCHER MODAL */}
      {printVoucher && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-150">
            {/* Action buttons (hidden during print) */}
            <div className="flex items-center justify-between pb-4 border-b border-border print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-primary" />
                <span className="text-sm font-black text-foreground">معاينة وطباعة إيصال السند المالي</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-primary text-white rounded-xl text-xs font-bold shadow-md hover:bg-primary/90 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  طباعة الآن
                </button>
                <button
                  onClick={() => setPrintVoucher(null)}
                  className="p-1.5 text-text-muted hover:text-foreground rounded-lg hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Area */}
            <div className="p-6 bg-white border border-gray-200 rounded-xl my-4 text-right space-y-4 font-sans">
              {/* Header */}
              <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900">{storeName}</h2>
                  <p className="text-[11px] text-slate-500 font-bold">الفرع الرئيسي</p>
                </div>
                <div className="text-left font-mono">
                  <div className="text-xs font-black text-slate-900">{printVoucher.voucher_number}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatArDate(printVoucher.created_at || Date.now(), true)}
                  </div>
                </div>
              </div>

              {/* Title Badge */}
              <div className="text-center py-2">
                <span
                  className={`inline-block px-5 py-1.5 rounded-lg text-sm font-black border ${
                    printVoucher.type === "receipt"
                      ? "bg-[#ECFDF5] text-[#0F4C3A] border-[#86EFAC]"
                      : "bg-rose-50 text-rose-800 border-rose-300"
                  }`}
                >
                  {printVoucher.type === "receipt"
                    ? "سند قـبـض وتوريد نقدية (Receipt Voucher)"
                    : "سند صـرف نقدية (Payment Voucher)"}
                </span>
              </div>

              {/* Amount Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">المبلغ المطلوب / المدفوع:</span>
                <span className="text-base font-black text-slate-900 font-mono">
                  {formatCurrency(printVoucher.amount, currencyCode)}
                </span>
              </div>

              {/* Tafqeet in Arabic Words */}
              <div className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200 rounded-lg p-2.5">
                <span className="font-bold text-amber-900">فقط وقدره: </span>
                <span className="font-bold">
                  {printVoucher.amount_in_words_ar || `${formatCurrency(printVoucher.amount, currencyCode)} فقط لا غير`}
                </span>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">
                    {printVoucher.type === "receipt" ? "استلمنا من السيد/ة:" : "يُصرف إلى السيد/ة:"}
                  </span>
                  <span className="font-black text-slate-900">{printVoucher.person_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الخزينة المعنية:</span>
                  <span className="font-black text-slate-900">{printVoucher.safe?.name_ar || "الخزينة الرئيسية"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">طريقة الدفع:</span>
                  <span className="font-bold text-slate-800">
                    {printVoucher.payment_method === "cash" ? "نقداً" : printVoucher.payment_method}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الحالة:</span>
                  <span className="font-bold text-[#0A3A2C]">معتمد ومقيد بالدفاتر ✅</span>
                </div>
              </div>

              {/* Notes */}
              <div className="text-xs pt-1">
                <span className="text-slate-400 font-bold block text-[10px]">وذلك مقابل (البيان):</span>
                <p className="font-medium text-slate-800 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  {printVoucher.notes || "لا توجد ملاحظات إضافية"}
                </p>
              </div>

              {/* Signatures */}
              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">
                    {printVoucher.type === "receipt" ? "المودع / العميل" : "المستلم"}
                  </span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">أمين الخزينة</span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">اعتماد المدير المالي</span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECT TRANSFER WITH REASON */}
      {rejectModalOpen && transferToReject && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-red-50 text-red-900 border-red-100">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-600" />
                <h3 className="font-black text-sm">رفض واسترداد الحوالة المالية</h3>
              </div>
              <button
                onClick={() => {
                  setRejectModalOpen(false);
                  setTransferToReject(null);
                }}
                className="text-text-muted hover:text-foreground cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRejectTransfer} className="p-5 space-y-4">
              <div className="p-3 bg-red-50/50 border border-red-200 rounded-xl space-y-1.5 text-xs text-red-900">
                <div className="flex justify-between font-bold">
                  <span>رقم الحوالة:</span>
                  <span className="font-mono">{transferToReject.transfer_number}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>المبلغ المراد استرجاعه:</span>
                  <span className="font-black font-mono text-sm text-red-700">
                    {formatCurrency(transferToReject.sent_amount, currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-text-muted">
                  <span>المسار:</span>
                  <span>
                    من [{transferToReject.from_safe?.name_ar}] إلى [{transferToReject.to_safe?.name_ar}]
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  سبب الرفض وعدم المطابقة (إلزامي للرقابة) <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="اكتب سبب الرفض بالتفصيل (مثل: عجز في النقدية المسلمة، خطأ في الحساب المستلم، إلخ)..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-red-500"
                ></textarea>
              </div>

              <div className="text-[11px] text-text-muted bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                ℹ️ بمجرد تأكيد الرفض، سيقوم النظام تلقائياً برد كامل المبلغ والرسوم إلى رصيد الخزينة المصدر وتوثيق حركة عكسية بالدفاتر.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setRejectModalOpen(false);
                    setTransferToReject(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  disabled={submitting || !rejectionReason.trim()}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-red-600 hover:bg-red-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جاري المعالجة..." : "تأكيد الرفض واسترداد النقدية"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE TRANSFER MODAL */}
      {printTransfer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-150">
            {/* Action buttons (hidden during print) */}
            <div className="flex items-center justify-between pb-4 border-b border-border print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-blue-600" />
                <span className="text-sm font-black text-foreground">معاينة وطباعة إيصال التحويل المالي</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md hover:bg-blue-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  طباعة الآن
                </button>
                <button
                  onClick={() => setPrintTransfer(null)}
                  className="p-1.5 text-text-muted hover:text-foreground rounded-lg hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Area */}
            <div className="p-6 bg-white border border-gray-200 rounded-xl my-4 text-right space-y-4 font-sans">
              {/* Header */}
              <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900">{storeName}</h2>
                  <p className="text-[11px] text-slate-500 font-bold">الفرع الرئيسي</p>
                </div>
                <div className="text-left font-mono">
                  <div className="text-xs font-black text-slate-900">{printTransfer.transfer_number}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatArDate(printTransfer.created_at || Date.now(), true)}
                  </div>
                </div>
              </div>

              {/* Title Badge */}
              <div className="text-center py-2">
                <span className="inline-block px-5 py-1.5 rounded-lg text-sm font-black border bg-blue-50 text-blue-900 border-blue-200">
                  مستند تحويل مالي بين الخزن (Cash Transfer Voucher)
                </span>
              </div>

              {/* Amount Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">المبلغ المحول:</span>
                <span className="text-base font-black text-slate-900 font-mono">
                  {formatCurrency(printTransfer.sent_amount, currencyCode)}
                </span>
              </div>

              {/* Tafqeet in Arabic Words */}
              <div className="text-xs text-slate-700 bg-blue-50/50 border border-blue-200 rounded-lg p-2.5">
                <span className="font-bold text-blue-900">فقط وقدره: </span>
                <span className="font-bold">
                  {`${formatCurrency(printTransfer.sent_amount, currencyCode)} فقط لا غير`}
                </span>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الخزينة المحول منها (المصدر):</span>
                  <span className="font-black text-slate-900">{printTransfer.from_safe?.name_ar || printTransfer.from_safe_id}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الخزينة المحول إليها (المستلم):</span>
                  <span className="font-black text-slate-900">{printTransfer.to_safe?.name_ar || printTransfer.to_safe_id}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الموظف القائم بالتحويل:</span>
                  <span className="font-bold text-slate-800">{printTransfer.creator?.name || "مسؤول الخزينة"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">مندوب النقل:</span>
                  <span className="font-bold text-slate-800">{printTransfer.courier_name || "تحويل داخلي مباشر"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">حالة التحويل:</span>
                  <span className="font-bold text-slate-800">
                    {printTransfer.status === "completed"
                      ? "مكتملة ومودعة بالخزينة ✅"
                      : printTransfer.status === "pending"
                      ? "قيد الانتظار ⏳"
                      : "مرفوضة ومردودة ❌"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">مؤكد الاستلام:</span>
                  <span className="font-bold text-slate-800">{printTransfer.confirmer?.name || "في انتظار التأكيد"}</span>
                </div>
              </div>

              {printTransfer.rejection_reason && (
                <div className="text-xs pt-1">
                  <span className="text-red-500 font-bold block text-[10px]">سبب الرفض:</span>
                  <p className="font-medium text-red-700 bg-red-50 p-2 rounded-lg border border-red-200">
                    {printTransfer.rejection_reason}
                  </p>
                </div>
              )}

              {/* Notes */}
              <div className="text-xs pt-1">
                <span className="text-slate-400 font-bold block text-[10px]">البيان والشرح:</span>
                <p className="font-medium text-slate-800 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  {printTransfer.notes || "تحويل مالي بين الخزن والحسابات"}
                </p>
              </div>

              {/* Signatures */}
              <div className="pt-6 border-t border-slate-200 grid grid-cols-4 gap-2 text-center text-xs">
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">أمين الخزينة المرسل</span>
                  <div className="border-b border-dotted border-slate-400 w-20 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">مندوب النقل</span>
                  <div className="border-b border-dotted border-slate-400 w-20 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">أمين الخزينة المستلم</span>
                  <div className="border-b border-dotted border-slate-400 w-20 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">اعتماد المدير المالي</span>
                  <div className="border-b border-dotted border-slate-400 w-20 mx-auto"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
