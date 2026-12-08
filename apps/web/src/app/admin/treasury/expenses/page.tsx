"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  Plus,
  Search,
  RefreshCw,
  Printer,
  Calendar,
  Coins,
  Tag,
  Building2,
  X,
  CheckCircle2,
  AlertCircle,
  ReceiptText,
  ArrowRight,
  PieChart,
  UploadCloud,
  Eye,
  Camera,
  Layers,
  Check
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { authFetch, getStoredUser } from "@/lib/api";
import { selectDefaultExpenseSafeId } from "@/lib/round7-helpers";
import {
  useStoreCurrency,
  formatCurrency,
  formatArDate,
} from "@/lib/store-currency";

export default function ExpensesPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const storedUser = getStoredUser<{ tenant?: { name?: string } }>();
  const storeName = storedUser?.tenant?.name || "المنشأة التجارية";

  const [expenses, setExpenses] = useState<any[]>([]);
  const [safes, setSafes] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [printExpense, setPrintExpense] = useState<any | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSafe, setSelectedSafe] = useState("");
  const [selectedDate, setSelectedDate] = useState("");

  // New Category State
  const [newCatName, setNewCatName] = useState("");
  const [newCatIsTax, setNewCatIsTax] = useState(false);

  // Form State
  const [form, setForm] = useState({
    safe_id: "",
    category_id: "",
    net_amount: "",
    tax_rate: "0",
    recipient_name: "",
    vendor_invoice_number: "",
    receipt_image: "",
    notes: "",
  });

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [expRes, safeRes, catRes] = await Promise.all([
        authFetch("/api/treasury/expenses").then((r) => r.json()),
        authFetch("/api/treasury/safes").then((r) => r.json()),
        authFetch("/api/treasury/categories").then((r) => r.json()),
      ]);

      if (expRes.success) {
        setExpenses(expRes.data.data || expRes.data || []);
      }
      if (safeRes.success) {
        const nextSafes = safeRes.data || [];
        setSafes(nextSafes);
        if (nextSafes.length > 0 && !form.safe_id) {
          setForm((prev) => ({ ...prev, safe_id: selectDefaultExpenseSafeId(nextSafes) }));
        }
      }
      if (catRes.success) {
        const cats = catRes.data.expense_categories || [];
        setCategories(cats);
        if (cats.length > 0 && !form.category_id) {
          setForm((prev) => ({ ...prev, category_id: cats[0].id }));
        }
      }
    } catch (err) {
      console.error("Expenses fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Calculations for Form
  const netNum = parseFloat(form.net_amount) || 0;
  const taxRateNum = parseFloat(form.tax_rate) || 0;
  const taxAmountCalc = netNum * (taxRateNum / 100);
  const totalAmountCalc = netNum + taxAmountCalc;

  // Selected Safe & Negative Guard Check
  const selectedSafeObj = useMemo(() => {
    return safes.find((s) => String(s.id) === String(form.safe_id));
  }, [safes, form.safe_id]);

  const safeAvailableBalance = parseFloat(selectedSafeObj?.current_balance || "0");
  const isInsufficientBalance = totalAmountCalc > 0 && totalAmountCalc > safeAvailableBalance;

  // Handle Image File Upload (Convert to Base64)
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        showToast("error", "حجم الصورة كبير جداً (الحد الأقصى 2 ميجابايت)");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setForm((prev) => ({ ...prev, receipt_image: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  // Submit Expense
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (netNum <= 0) {
      showToast("error", "يرجى كتابة مبلغ صحيح للمصروف");
      return;
    }
    if (!form.recipient_name.trim()) {
      showToast("error", "يرجى كتابة اسم المستلم أو المستفيد");
      return;
    }
    if (isInsufficientBalance) {
      showToast("error", `رصيد الخزينة (${formatCurrency(safeAvailableBalance, currencyCode)}) لا يكفي لصرف هذا المبلغ!`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/expenses", {
        method: "POST",
        body: JSON.stringify({
          safe_id: form.safe_id,
          category_id: form.category_id,
          net_amount: netNum,
          tax_rate: taxRateNum,
          recipient_name: form.recipient_name,
          vendor_invoice_number: form.vendor_invoice_number || null,
          receipt_image: form.receipt_image || null,
          notes: form.notes || null,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", "تم تسجيل المصروف وصرفه من الخزينة بنجاح");
        setModalOpen(false);
        setForm({
          safe_id: selectDefaultExpenseSafeId(safes),
          category_id: categories[0]?.id || "",
          net_amount: "",
          tax_rate: "0",
          recipient_name: "",
          vendor_invoice_number: "",
          receipt_image: "",
          notes: "",
        });
        fetchData();
      } else {
        showToast("error", data.message || "فشل تسجيل المصروف");
      }
    } catch (err) {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Custom Category
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      showToast("error", "يرجى إدخال اسم بند المصروف");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch("/api/treasury/expense-categories", {
        method: "POST",
        body: JSON.stringify({
          name_ar: newCatName.trim(),
          is_tax_deductible: newCatIsTax,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", "تم إضافة بند المصروف الجديد بنجاح");
        setCategoryModalOpen(false);
        setNewCatName("");
        setNewCatIsTax(false);
        fetchData();
        if (data.data?.id) {
          setForm((prev) => ({ ...prev, category_id: data.data.id }));
        }
      } else {
        showToast("error", data.message || "فشل إضافة البند");
      }
    } catch (err) {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered List
  const filteredExpenses = expenses.filter((exp) => {
    const matchesSearch =
      searchQuery === "" ||
      exp.recipient_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.expense_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.notes?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = selectedCategory === "" || String(exp.category_id) === String(selectedCategory);
    const matchesSafe = selectedSafe === "" || String(exp.safe_id) === String(selectedSafe);
    const matchesDate = selectedDate === "" || exp.created_at?.startsWith(selectedDate);

    return matchesSearch && matchesCategory && matchesSafe && matchesDate;
  });

  // KPI Calculations
  const todayTotal = expenses
    .filter((e) => new Date(e.created_at).toDateString() === new Date().toDateString())
    .reduce((sum, e) => sum + parseFloat(e.total_amount || 0), 0);

  const monthTotal = expenses.reduce((sum, e) => sum + parseFloat(e.total_amount || 0), 0);
  const totalTax = expenses.reduce((sum, e) => sum + parseFloat(e.tax_amount || 0), 0);

  // Category Distribution for Visual Chart
  const categoryBreakdown = useMemo(() => {
    const map: { [key: string]: { name: string; amount: number; count: number } } = {};
    expenses.forEach((e) => {
      const catName = e.category?.name_ar || "عام / نثريات";
      const amt = parseFloat(e.total_amount || 0);
      if (!map[catName]) {
        map[catName] = { name: catName, amount: 0, count: 0 };
      }
      map[catName].amount += amt;
      map[catName].count += 1;
    });

    const total = Object.values(map).reduce((sum, item) => sum + item.amount, 0);

    return Object.values(map)
      .map((item) => ({
        ...item,
        percentage: total > 0 ? (item.amount / total) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  return (
    <div className="space-y-4 font-sans">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-xl border flex items-center gap-2 text-xs font-bold transition-all ${
            toast.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#0F4C3A]/20"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/20"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/treasury"
            className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-border flex items-center justify-center text-slate-600 transition-colors"
            title="العودة للخزائن المركزية"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
              <h1 className="text-lg font-black text-slate-900">سجل المصروفات النثرية والتشغيلية</h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              توثيق وصرف فواتير المصروفات اليومية، النثريات، والخدمات مع حساب الضرائب وحماية الصرف بالسالب.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCategoryModalOpen(true)}
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-border px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            title="إضافة بند مصروف مخصص جديد"
          >
            <Layers className="w-4 h-4 text-primary" />
            <span>+ بند مصروف جديد</span>
          </button>

          <button
            onClick={() => setModalOpen(true)}
            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md shadow-rose-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل مصروف جديد</span>
          </button>

          <button
            onClick={() => window.print()}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="طباعة التقرير"
          >
            <Printer className="w-4 h-4" />
          </button>

          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-border text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">مصروفات اليوم</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-28 my-1" />
          ) : (
            <p className="text-xl font-black text-rose-600">{formatCurrency(todayTotal, currencyCode)}</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">سندات اليوم المسجلة</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">إجمالي المصروفات الحالية</span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-28 my-1" />
          ) : (
            <p className="text-xl font-black text-slate-800">{formatCurrency(monthTotal, currencyCode)}</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">إجمالي الحركات المحملة</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">ضرائب القيمة المضافة</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-24 my-1" />
          ) : (
            <p className="text-xl font-black text-amber-700">{formatCurrency(totalTax, currencyCode)}</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">ضريبة مدفوعة قابلة للخصم</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between mb-1.5 text-slate-500">
            <span className="text-xs font-bold">عدد السندات المسجلة</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ReceiptText className="w-4 h-4" />
            </div>
          </div>
          {isLoading ? (
            <Skeleton className="h-7 w-16 my-1" />
          ) : (
            <p className="text-xl font-black text-blue-700">{expenses.length}</p>
          )}
          <span className="text-[10px] text-slate-400 font-medium">سند مصروف معتمد وموثق</span>
        </div>
      </div>

      {/* Expense Distribution Breakdown Widget (Module 11-E Spec) */}
      {categoryBreakdown.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-rose-600" />
              <h3 className="text-xs font-black text-slate-800">توزيع المصروفات حسب البند (Expense Distribution)</h3>
            </div>
            <span className="text-[11px] text-slate-400 font-bold">إجمالي النفقات: {formatCurrency(monthTotal, currencyCode)}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {categoryBreakdown.slice(0, 6).map((cat, idx) => (
              <div key={idx} className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 truncate max-w-[150px]">{cat.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-rose-600">{formatCurrency(cat.amount, currencyCode)}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-black font-mono">
                      {cat.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
                {/* Progress bar */}
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(5, cat.percentage))}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex flex-wrap items-center gap-3 text-xs font-bold">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="بحث برقم السند، اسم المستفيد، أو البيان..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-border rounded-xl pr-9 pl-3 py-2 text-slate-800 focus:outline-hidden focus:border-rose-500"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="bg-slate-50 border border-border rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:border-rose-500 cursor-pointer"
        >
          <option value="">جميع بنود المصروفات</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name_ar}
            </option>
          ))}
        </select>

        <select
          value={selectedSafe}
          onChange={(e) => setSelectedSafe(e.target.value)}
          className="bg-slate-50 border border-border rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:border-rose-500 cursor-pointer"
        >
          <option value="">جميع الخزائن</option>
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
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-slate-50 border border-border rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:border-rose-500 cursor-pointer"
        />

        {(searchQuery || selectedCategory || selectedSafe || selectedDate) && (
          <button
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("");
              setSelectedSafe("");
              setSelectedDate("");
            }}
            className="text-rose-600 hover:text-rose-700 font-bold px-2 py-1 cursor-pointer"
          >
            إلغاء الفلاتر
          </button>
        )}
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-bold border-b border-border">
              <tr>
                <th className="p-3.5">رقم السند</th>
                <th className="p-3.5">تاريخ ووقت الصرف</th>
                <th className="p-3.5">البند والتصنيف</th>
                <th className="p-3.5">الخزينة المنفذة</th>
                <th className="p-3.5">المستفيد</th>
                <th className="p-3.5">المبلغ الصافي</th>
                <th className="p-3.5">الضريبة</th>
                <th className="p-3.5">إجمالي المصروف</th>
                <th className="p-3.5">المرفق</th>
                <th className="p-3.5">البيان والملاحظات</th>
                <th className="p-3.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-24" /></td>
                    <td className="p-3.5"><Skeleton className="h-5 w-16 rounded-md" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-28" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-16" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-14" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-6 w-14 rounded-md" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-32" /></td>
                    <td className="p-3.5 text-center"><Skeleton className="h-7 w-16 rounded-lg mx-auto" /></td>
                  </tr>
                ))
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-12 text-center text-slate-400">
                    لا توجد سندات مصروفات مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">{exp.expense_number}</td>
                    <td className="p-3.5 font-mono text-slate-500">
                      {formatArDate(exp.created_at, true)}
                    </td>
                    <td className="p-3.5">
                      <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md font-bold">
                        {exp.category?.name_ar || "عام"}
                      </span>
                    </td>
                    <td className="p-3.5 font-bold text-slate-700">{exp.safe?.name_ar || "-"}</td>
                    <td className="p-3.5 font-bold text-slate-900">{exp.recipient_name}</td>
                    <td className="p-3.5 font-mono">{formatCurrency(exp.net_amount, currencyCode)}</td>
                    <td className="p-3.5 font-mono text-slate-400">
                      {Number(exp.tax_amount) > 0 ? `${formatCurrency(exp.tax_amount, currencyCode)} (${exp.tax_rate}%)` : "—"}
                    </td>
                    <td className="p-3.5 font-mono font-black text-rose-600 text-sm">
                      {formatCurrency(exp.total_amount, currencyCode)}
                    </td>
                    <td className="p-3.5">
                      {exp.receipt_image_path ? (
                        <button
                          onClick={() => setPreviewImage(exp.receipt_image_path)}
                          className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                          title="عرض صورة الفاتورة"
                        >
                          <Eye className="w-3 h-3" />
                          <span>معاينة</span>
                        </button>
                      ) : (
                        <span className="text-slate-300 font-mono text-[10px]">لا يوجد</span>
                      )}
                    </td>
                    <td className="p-3.5 text-slate-500 max-w-xs truncate">{exp.notes || "—"}</td>
                    <td className="p-3.5 text-center">
                      <button
                        onClick={() => setPrintExpense(exp)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 mx-auto cursor-pointer transition-colors"
                        title="طباعة سند صرف رسمي"
                      >
                        <Printer className="w-3.5 h-3.5 text-rose-600" />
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

      {/* Modal: New Expense Form */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg overflow-hidden space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="p-5 flex items-center justify-between border-b bg-rose-50 text-rose-900 border-rose-100 sticky top-0 bg-white/90 backdrop-blur-md z-10">
              <div className="flex items-center gap-2">
                <ArrowDownLeft className="w-5 h-5 text-rose-600" />
                <h3 className="font-black text-sm">تسجيل وصرف مصروف تشغيلي جديد</h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
              {/* Safe Selector & Available Balance */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    الخزينة المنفذة للصرف <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-bold text-[#0A3A2C]">
                    الرصيد المتاح: {formatCurrency(safeAvailableBalance, currencyCode)}
                  </span>
                </div>
                <select
                  value={form.safe_id}
                  onChange={(e) => setForm({ ...form, safe_id: e.target.value })}
                  required
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-bold text-slate-800 focus:outline-hidden focus:border-rose-500 cursor-pointer"
                >
                  {safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_ar} (رصيد: {formatCurrency(s.current_balance, currencyCode)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Negative Guard Warning Banner */}
              {isInsufficientBalance && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2 animate-in shake">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>
                    🚫 رصيد الخزينة المتاح ({formatCurrency(safeAvailableBalance, currencyCode)}) لا يكفي لصرف إجمالي هذا المصروف ({formatCurrency(totalAmountCalc, currencyCode)})! يرجى تقليل المبلغ أو اختيار خزينة أخرى.
                  </span>
                </div>
              )}

              {/* Category */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    بند المصروف <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(true)}
                    className="text-[11px] text-primary hover:underline font-bold"
                  >
                    + إضافة بند جديد
                  </button>
                </div>
                <select
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  required
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-bold text-slate-800 focus:outline-hidden focus:border-rose-500 cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* Recipient */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  اسم المستفيد / الجهة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: شركة الكهرباء، مالك العقار، فني الصيانة..."
                  value={form.recipient_name}
                  onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-bold text-slate-800 focus:outline-hidden focus:border-rose-500"
                />
              </div>

              {/* Amounts Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    المبلغ الصافي ({symbol}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={form.net_amount}
                    onChange={(e) => setForm({ ...form, net_amount: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-black text-slate-900 text-sm focus:outline-hidden focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">نسبة الضريبة (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="0"
                    value={form.tax_rate}
                    onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-bold text-slate-800 focus:outline-hidden focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Live Calculated Total */}
              <div
                className={`p-3 rounded-xl border flex items-center justify-between transition-colors ${
                  isInsufficientBalance
                    ? "bg-rose-100 border-rose-300 text-rose-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div>
                  <span className="text-[11px] font-bold block">إجمالي المبلغ المنصرف:</span>
                  <span className="text-base font-black font-mono">{formatCurrency(totalAmountCalc, currencyCode)}</span>
                </div>
                <div className="text-left text-[11px] font-bold">
                  <span>الضريبة: {formatCurrency(taxAmountCalc, currencyCode)}</span>
                </div>
              </div>

              {/* Invoice Number */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">رقم الفاتورة الضريبية / الإيصال (إن وجد)</label>
                <input
                  type="text"
                  placeholder="مثال: INV-10928..."
                  value={form.vendor_invoice_number}
                  onChange={(e) => setForm({ ...form, vendor_invoice_number: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl text-slate-800 focus:outline-hidden focus:border-rose-500"
                />
              </div>

              {/* Receipt Image / Camera Upload (Module 11-E Spec) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">صورة الفاتورة / المرفق (Invoice Attachment)</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 p-2.5 bg-slate-50 border border-dashed border-slate-300 hover:border-rose-400 rounded-xl cursor-pointer text-slate-600 font-bold transition-colors">
                    <Camera className="w-4 h-4 text-rose-500" />
                    <span className="text-[11px]">
                      {form.receipt_image ? "تغيير صورة الإيصال المرفقة" : "التقاط أو رفع صورة الإيصال"}
                    </span>
                    <input type="file" accept="image/*" capture="environment" onChange={handleImageChange} className="hidden" />
                  </label>
                  {form.receipt_image && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, receipt_image: "" }))}
                      className="p-2.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl cursor-pointer"
                      title="حذف الصورة"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {form.receipt_image && (
                  <div className="mt-2 relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200">
                    <img src={form.receipt_image} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">بيان وملاحظات الصرف</label>
                <textarea
                  rows={2}
                  placeholder="تفاصيل إضافية عن سبب الصرف..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl text-slate-800 focus:outline-hidden focus:border-rose-500"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting || isInsufficientBalance}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowDownLeft className="w-4 h-4" />}
                  {isInsufficientBalance ? "الرصيد لا يكفي" : "صرف وقيد المصروف فوراً"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Custom Expense Category */}
      {categoryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-md overflow-hidden space-y-4">
            <div className="p-5 flex items-center justify-between border-b bg-slate-50 text-slate-800 border-slate-200">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                <h3 className="font-black text-sm">إضافة بند مصروف مخصص جديد</h3>
              </div>
              <button onClick={() => setCategoryModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  اسم بند المصروف <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: دعاية وإعلان، شحن وتوصيل، زكاة وصدقات..."
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-border rounded-xl font-bold text-slate-800 focus:outline-hidden focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-border">
                <input
                  type="checkbox"
                  id="tax_deductible"
                  checked={newCatIsTax}
                  onChange={(e) => setNewCatIsTax(e.target.checked)}
                  className="w-4 h-4 text-primary rounded cursor-pointer"
                />
                <label htmlFor="tax_deductible" className="font-bold text-slate-700 cursor-pointer">
                  خاضع للضريبة وقابل للخصم الضريبي (Tax Deductible)
                </label>
              </div>

              <div className="flex gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-primary hover:bg-primary/90 text-white py-2.5 rounded-xl font-bold shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  حفظ البند الجديد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Preview Receipt Image */}
      {previewImage && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 shadow-2xl border border-border space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-black text-slate-900">معاينة صورة الفاتورة / الإيصال</span>
              <button onClick={() => setPreviewImage(null)} className="p-1 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto flex items-center justify-center bg-slate-50 rounded-xl p-2">
              <img src={previewImage} alt="Receipt" className="max-w-full h-auto rounded-lg shadow-xs" />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Printable Expense Payment Voucher */}
      {printExpense && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-150">
            {/* Header / Actions (Hidden during print) */}
            <div className="flex items-center justify-between pb-4 border-b border-border print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-rose-600" />
                <span className="text-sm font-black text-slate-900">معاينة وطباعة سند صرف المصروف</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold shadow-md hover:bg-rose-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  طباعة الآن
                </button>
                <button
                  onClick={() => setPrintExpense(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Area */}
            <div className="p-6 bg-white border border-slate-200 rounded-xl my-4 text-right space-y-4 font-sans">
              <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900">{storeName}</h2>
                  <p className="text-[11px] text-slate-500 font-bold">الفرع الرئيسي</p>
                </div>
                <div className="text-left font-mono">
                  <div className="text-xs font-black text-slate-900">{printExpense.expense_number}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatArDate(printExpense.created_at, true)}
                  </div>
                </div>
              </div>

              <div className="text-center py-1">
                <span className="inline-block px-5 py-1.5 rounded-lg text-sm font-black border bg-rose-50 text-rose-800 border-rose-300">
                  سند صـرف مصروف تشغيلي (Expense Payment Voucher)
                </span>
              </div>

              {/* Amount Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-600 block">إجمالي المبلغ المنصرف:</span>
                  <span className="text-[10px] text-slate-400">
                    (صافي: {formatCurrency(printExpense.net_amount, currencyCode)} + ضريبة: {formatCurrency(printExpense.tax_amount || 0, currencyCode)})
                  </span>
                </div>
                <span className="text-lg font-black text-rose-600 font-mono">
                  {formatCurrency(printExpense.total_amount, currencyCode)}
                </span>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">يُصرف إلى السيد/ة (المستفيد):</span>
                  <span className="font-black text-slate-900">{printExpense.recipient_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">بند المصروف والتصنيف:</span>
                  <span className="font-black text-slate-900">{printExpense.category?.name_ar || "مصروف تشغيلي"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">الخزينة المنفذة للصرف:</span>
                  <span className="font-bold text-slate-800">{printExpense.safe?.name_ar || "الخزينة الرئيسية"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">رقم الفاتورة الضريبية:</span>
                  <span className="font-mono font-bold text-slate-800">{printExpense.vendor_invoice_number || "غير محدد"}</span>
                </div>
              </div>

              {/* Notes */}
              <div className="text-xs pt-1">
                <span className="text-slate-400 font-bold block text-[10px]">بيان سبب الصرف (الملاحظات):</span>
                <p className="font-medium text-slate-800 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  {printExpense.notes || "لا توجد ملاحظات إضافية"}
                </p>
              </div>

              {/* Signatures */}
              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">المستلم (الجهة المستفيدة)</span>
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
    </div>
  );
}
