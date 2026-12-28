"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FolderTree,
  Plus,
  Search,
  BookOpen,
  Building2,
  TrendingUp,
  TrendingDown,
  Scale,
  ShieldCheck,
  Edit2,
  Trash2,
  X,
  Printer,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Clock,
  Layers,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { authFetch } from "@/lib/api";
import { formatCurrency, formatArDate, useStoreCurrency } from "@/lib/store-currency";

export default function ChartOfAccountsPage() {
  const { currencyCode } = useStoreCurrency();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({
    total_assets: 0,
    total_liabilities: 0,
    total_equity: 0,
    total_revenues: 0,
    total_expenses: 0,
    accounts_count: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<any | null>(null);
  const [ledgerData, setLedgerData] = useState<any | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  // Forms
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [addForm, setAddForm] = useState({
    parent_id: "",
    code: "",
    name_ar: "",
    name_en: "",
    notes: "",
  });

  const [editForm, setEditForm] = useState({
    id: 0,
    name_ar: "",
    name_en: "",
    notes: "",
    is_active: true,
  });

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchAccounts = async () => {
    setIsLoading(true);
    try {
      const res = await authFetch("/api/accounting/chart-of-accounts").then((r) => r.json());
      if (res.success) {
        setAccounts(res.data.accounts || []);
        setStats(res.data.stats || {});
      }
    } catch (e) {
      console.error("Fetch COA error:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authFetch("/api/accounting/chart-of-accounts", {
        method: "POST",
        body: JSON.stringify(addForm),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم إنشاء الحساب المحاسبي بنجاح ✅");
        setAddModalOpen(false);
        setAddForm({ parent_id: "", code: "", name_ar: "", name_en: "", notes: "" });
        fetchAccounts();
      } else {
        showToast("error", data.message || "فشلت العملية");
      }
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/accounting/chart-of-accounts/${editForm.id}`, {
        method: "PUT",
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم تحديث بيانات الحساب بنجاح ✅");
        setEditModalOpen(false);
        fetchAccounts();
      } else {
        showToast("error", data.message || "فشل التحديث");
      }
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async (id: number, name: string) => {
    if (!confirm(`هل أنت متأكد من رغبتك في حذف الحساب [${name}] نهائياً؟`)) return;
    try {
      const res = await authFetch(`/api/accounting/chart-of-accounts/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "تم حذف الحساب بنجاح");
        fetchAccounts();
      } else {
        showToast("error", data.message || "لا يمكن حذف هذا الحساب");
      }
    } catch {
      showToast("error", "حدث خطأ في الخادم");
    }
  };

  const openLedgerModal = async (account: any) => {
    setSelectedAccount(account);
    setLedgerModalOpen(true);
    setLedgerLoading(true);
    try {
      const res = await authFetch(`/api/accounting/general-ledger/${account.id}`).then((r) => r.json());
      if (res.success) {
        setLedgerData(res.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLedgerLoading(false);
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    const matchesCategory = activeCategory === "all" || acc.type === activeCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery || acc.code.includes(q) || acc.name_ar.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {feedback && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl border text-xs font-black flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200 ${
            feedback.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#22C55E]/20"
              : "bg-red-600 text-white border-red-500 shadow-red-500/20"
          }`}
        >
          {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header & Quick Links */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight">دليل وشجرة الحسابات (Chart of Accounts)</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-900 border border-indigo-300">
              Module 11-F المحاسبة المزدوجة
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            الهيكل الهرمي المرن للحسابات المحاسبية العامة (الأصول، الخصوم، حقوق الملكية، الإيرادات، والمصروفات).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/accounting/journal"
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-extrabold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <BookOpen className="size-4 text-indigo-600" />
            <span>دفتر اليومية العامة</span>
          </Link>
          <Link
            href="/admin/accounting/statements"
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-extrabold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <Scale className="size-4 text-primary" />
            <span>القوائم المالية والزكاة</span>
          </Link>
          <button
            onClick={() => setAddModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="size-4" />
            <span>+ إضافة حساب فرعي</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Assets */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 font-bold mb-1">
            <span>1- إجمالي الأصول</span>
            <Building2 className="size-4 text-blue-600" />
          </div>
          <div className="text-lg font-black text-blue-800 font-mono">
            {formatCurrency(stats.total_assets || 0, currencyCode)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">الخزن والبنك والعملاء والمخزون</span>
        </div>

        {/* Liabilities */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 font-bold mb-1">
            <span>2- إجمالي الخصوم</span>
            <TrendingDown className="size-4 text-rose-600" />
          </div>
          <div className="text-lg font-black text-rose-800 font-mono">
            {formatCurrency(stats.total_liabilities || 0, currencyCode)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">مستحقات الموردين والضريبة</span>
        </div>

        {/* Equity */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 font-bold mb-1">
            <span>3- حقوق الملكية</span>
            <ShieldCheck className="size-4 text-purple-600" />
          </div>
          <div className="text-lg font-black text-purple-800 font-mono">
            {formatCurrency(stats.total_equity || 0, currencyCode)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">رأس المال والاحتياطيات</span>
        </div>

        {/* Revenue */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 font-bold mb-1">
            <span>4- إجمالي الإيرادات</span>
            <TrendingUp className="size-4 text-primary" />
          </div>
          <div className="text-lg font-black text-[#0F4C3A] font-mono">
            {formatCurrency(stats.total_revenues || 0, currencyCode)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">مبيعات البضائع وغيرها</span>
        </div>

        {/* Expenses */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 font-bold mb-1">
            <span>5- إجمالي المصروفات</span>
            <ArrowUpRight className="size-4 text-amber-600" />
          </div>
          <div className="text-lg font-black text-amber-800 font-mono">
            {formatCurrency(stats.total_expenses || 0, currencyCode)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">تكلفة المبيعات والتشغيل</span>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
        {/* Category Tabs & Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-bold">
            <button
              onClick={() => setActiveCategory("all")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer font-bold ${
                activeCategory === "all" ? "bg-indigo-700 text-white shadow-xs" : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-100"
              }`}
            >
              كافة الحسابات ({accounts.length})
            </button>
            <button
              onClick={() => setActiveCategory("asset")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeCategory === "asset" ? "bg-blue-600 text-white shadow-xs" : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              1- الأصول (Assets)
            </button>
            <button
              onClick={() => setActiveCategory("liability")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeCategory === "liability" ? "bg-rose-600 text-white shadow-xs" : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              2- الخصوم (Liabilities)
            </button>
            <button
              onClick={() => setActiveCategory("equity")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeCategory === "equity" ? "bg-purple-600 text-white shadow-xs" : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              3- حقوق الملكية (Equity)
            </button>
            <button
              onClick={() => setActiveCategory("revenue")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeCategory === "revenue" ? "bg-primary text-white shadow-xs" : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              4- الإيرادات (Revenues)
            </button>
            <button
              onClick={() => setActiveCategory("expense")}
              className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeCategory === "expense" ? "bg-amber-600 text-white shadow-xs" : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              5- المصروفات (Expenses)
            </button>
          </div>

          <div className="relative w-72">
            <Search className="w-3.5 h-3.5 text-text-muted absolute right-3 top-2.5" />
            <input
              type="text"
              placeholder="بحث بكود الحساب أو الاسم..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl pr-8 pl-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-indigo-600"
            />
          </div>
        </div>

        {/* Tree Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="p-3.5">كود الحساب (Code)</th>
                <th className="p-3.5">اسم الحساب المحاسبي</th>
                <th className="p-3.5">النوع</th>
                <th className="p-3.5">طبيعة الحساب</th>
                <th className="p-3.5">المستوى</th>
                <th className="p-3.5">يقبل قيود مباشرة</th>
                <th className="p-3.5 text-left font-mono">الرصيد التراكمي اللحظي</th>
                <th className="p-3.5 text-center">إجراءات الحساب</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {isLoading ? (
                <TableSkeleton columns={8} rows={8} />
              ) : filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={FolderTree}
                      title={accounts.length === 0 ? "شجرة الحسابات فارغة" : "لا توجد نتائج للبحث"}
                      description={
                        accounts.length === 0
                          ? "أضف أول حساب في دليل الحسابات لتفعيل القيود اليومية والتقارير المالية."
                          : "غيّر معايير البحث أو أضف حساباً جديداً يطابق الاسم المطلوب."
                      }
                      actionLabel={accounts.length === 0 ? "إضافة حساب جديد" : undefined}
                      onAction={accounts.length === 0 ? () => setAddModalOpen(true) : undefined}
                    />
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const indentPx = (acc.level - 1) * 20;

                  return (
                    <tr
                      key={acc.id}
                      className={`hover:bg-indigo-50/30 transition-colors ${
                        acc.level === 1
                          ? "bg-slate-50/80 font-black text-slate-900"
                          : acc.level === 2
                          ? "bg-white font-bold text-slate-800"
                          : "text-foreground"
                      }`}
                    >
                      <td className="p-3.5 font-mono font-bold">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-slate-800 border border-gray-200">
                          {acc.code}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2" style={{ marginRight: `${indentPx}px` }}>
                          {acc.level > 1 && <span className="text-slate-300">└─</span>}
                          <FolderTree
                            className={`w-4 h-4 shrink-0 ${
                              acc.level === 1
                                ? "text-indigo-600"
                                : acc.level === 2
                                ? "text-blue-500"
                                : "text-text-muted"
                            }`}
                          />
                          <span className={acc.level === 1 ? "text-sm text-indigo-950 font-black" : ""}>
                            {acc.name_ar}
                          </span>
                          {acc.name_en && (
                            <span className="text-[10px] text-text-muted font-sans">({acc.name_en})</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            acc.type === "asset"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : acc.type === "liability"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : acc.type === "equity"
                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                              : acc.type === "revenue"
                              ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {acc.type === "asset" && "أصل"}
                          {acc.type === "liability" && "التزام / خصم"}
                          {acc.type === "equity" && "حقوق ملكية"}
                          {acc.type === "revenue" && "إيراد"}
                          {acc.type === "expense" && "مصروف"}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            acc.nature === "debit" ? "text-blue-700 bg-blue-50" : "text-rose-700 bg-rose-50"
                          }`}
                        >
                          {acc.nature === "debit" ? "مدين (Debit)" : "دائن (Credit)"}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono text-text-muted text-center">{acc.level}</td>
                      <td className="p-3.5 text-center">
                        {acc.is_leaf ? (
                          <span className="text-[10px] text-[#0A3A2C] font-bold bg-[#ECFDF5] px-2 py-0.5 rounded">
                            نعم (حساب فرعي)
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded">
                            حساب رئيسي تجميعي
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-left font-mono font-black text-sm">
                        <span className={Number(acc.current_balance) < 0 ? "text-red-600" : "text-slate-900"}>
                          {formatCurrency(acc.current_balance, currencyCode)}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Ledger link */}
                          <button
                            onClick={() => openLedgerModal(acc)}
                            className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="عرض دفتر الأستاذ للحساب"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>كشف حساب</span>
                          </button>

                          {/* Edit button */}
                          <button
                            onClick={() => {
                              setEditForm({
                                id: acc.id,
                                name_ar: acc.name_ar,
                                name_en: acc.name_en || "",
                                notes: acc.notes || "",
                                is_active: acc.is_active,
                              });
                              setEditModalOpen(true);
                            }}
                            className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-gray-100 rounded-md cursor-pointer"
                            title="تعديل اسم الحساب والملاحظات"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete button (if not system) */}
                          {!acc.is_system && acc.is_leaf && (
                            <button
                              onClick={() => handleDeleteAccount(acc.id, acc.name_ar)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                              title="حذف الحساب"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: ADD SUB-ACCOUNT */}
      {addModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-indigo-50 text-indigo-950 border-indigo-100">
              <div className="flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-sm">إضافة حساب فرعي جديد في الشجرة المحاسبية</h3>
              </div>
              <button onClick={() => setAddModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddAccount} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  الحساب الأب (Parent Account) <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={addForm.parent_id}
                  onChange={(e) => {
                    const pId = e.target.value;
                    const parent = accounts.find((a) => String(a.id) === pId);
                    setAddForm({
                      ...addForm,
                      parent_id: pId,
                      code: parent ? `${parent.code}0` : "",
                    });
                  }}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600 cursor-pointer"
                >
                  <option value="">-- اختر الحساب الأب التابع له --</option>
                  {accounts
                    .filter((a) => !a.is_leaf || a.level < 4)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} - {a.name_ar} (المستوى {a.level})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    كود الحساب الفرعي <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: 5208..."
                    value={addForm.code}
                    onChange={(e) => setAddForm({ ...addForm, code: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold font-mono text-foreground focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    اسم الحساب بالعربية <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: إكراميات وعلاوات..."
                    value={addForm.name_ar}
                    onChange={(e) => setAddForm({ ...addForm, name_ar: e.target.value })}
                    className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الحساب بالإنجليزية (اختياري)</label>
                <input
                  type="text"
                  placeholder="e.g. Tips & Bonuses..."
                  value={addForm.name_en}
                  onChange={(e) => setAddForm({ ...addForm, name_en: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold font-sans text-foreground focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات وشرح الحساب</label>
                <textarea
                  rows={2}
                  placeholder="وصف طبيعة استخدام الحساب والقيود المسموحة..."
                  value={addForm.notes}
                  onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "جاري الحفظ..." : "حفظ الحساب الفرعي"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ACCOUNT */}
      {editModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-gray-50 border-border">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-sm">تعديل بيانات الحساب المحاسبي</h3>
              </div>
              <button onClick={() => setEditModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditAccount} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الحساب بالعربية</label>
                <input
                  type="text"
                  required
                  value={editForm.name_ar}
                  onChange={(e) => setEditForm({ ...editForm, name_ar: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الحساب بالإنجليزية</label>
                <input
                  type="text"
                  value={editForm.name_en}
                  onChange={(e) => setEditForm({ ...editForm, name_en: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold font-sans text-foreground focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition-all cursor-pointer"
                >
                  {submitting ? "جاري التحديث..." : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: GENERAL LEDGER ACCOUNT STATEMENT */}
      {ledgerModalOpen && selectedAccount && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-indigo-50 text-indigo-950 border-indigo-100">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-black text-sm">دفتر الأستاذ للحساب: {selectedAccount.name_ar}</h3>
                  <span className="text-[11px] font-mono text-text-muted">الكود المحاسبي: {selectedAccount.code}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1 bg-white border border-indigo-200 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> طباعة
                </button>
                <button onClick={() => setLedgerModalOpen(false)} className="text-text-muted hover:text-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-3 gap-3 p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-center">
                <div>
                  <span className="text-text-muted block text-[10px]">إجمالي المدين (Debit):</span>
                  <span className="font-mono text-sm text-blue-700">
                    {formatCurrency(ledgerData?.total_debit || 0, currencyCode)}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block text-[10px]">إجمالي الدائن (Credit):</span>
                  <span className="font-mono text-sm text-rose-700">
                    {formatCurrency(ledgerData?.total_credit || 0, currencyCode)}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block text-[10px]">الرصيد الختامي (Ending Balance):</span>
                  <span className="font-mono text-sm text-slate-900 font-black">
                    {formatCurrency(ledgerData?.ending_balance || selectedAccount.current_balance || 0, currencyCode)}
                  </span>
                </div>
              </div>

              {ledgerLoading ? (
                <div className="py-12 text-center text-xs text-text-muted">جاري تحميل حركات دفتر الأستاذ...</div>
              ) : !ledgerData?.lines || ledgerData.lines.length === 0 ? (
                <div className="py-12 text-center text-xs text-text-muted">
                  لا توجد قيود مسجلة على هذا الحساب حتى الآن.
                </div>
              ) : (
                <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
                    <tr>
                      <th className="p-2.5">رقم القيد</th>
                      <th className="p-2.5">التاريخ</th>
                      <th className="p-2.5">البيان والشرح</th>
                      <th className="p-2.5 text-left">مدين (+)</th>
                      <th className="p-2.5 text-left">دائن (-)</th>
                      <th className="p-2.5 text-left font-mono">الرصيد التراكمي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ledgerData.lines.map((l: any) => (
                      <tr key={l.id} className="hover:bg-gray-50/50">
                        <td className="p-2.5 font-mono font-bold text-indigo-700">{l.entry_number}</td>
                        <td className="p-2.5 font-mono text-text-muted">{formatArDate(l.entry_date)}</td>
                        <td className="p-2.5">{l.description}</td>
                        <td className="p-2.5 text-left font-mono font-bold text-blue-700">
                          {Number(l.debit) > 0 ? formatCurrency(l.debit, currencyCode) : "-"}
                        </td>
                        <td className="p-2.5 text-left font-mono font-bold text-rose-700">
                          {Number(l.credit) > 0 ? formatCurrency(l.credit, currencyCode) : "-"}
                        </td>
                        <td className="p-2.5 text-left font-mono font-black text-slate-900">
                          {formatCurrency(l.running_balance, currencyCode)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
