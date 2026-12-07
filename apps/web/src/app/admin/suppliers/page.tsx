"use client";

import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import Link from "next/link";
import {
  Building2,
  Plus,
  Search,
  Phone,
  MapPin,
  Coins,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Wallet,
  Eye,
  X,
  ChevronLeft,
  UserCheck,
} from "lucide-react";
import type { Supplier, SupplierBalanceType } from "@/lib/domain-types";

export default function SuppliersDirectoryPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [balanceFilter, setBalanceFilter] = useState<string>("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New Supplier Form State
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formTaxNumber, setFormTaxNumber] = useState("");
  const [formOpeningBalance, setFormOpeningBalance] = useState("0");
  const [formBalanceType, setFormBalanceType] = useState<SupplierBalanceType>("credit");
  const [formNotes, setFormNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fetchSuppliers = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/suppliers?search=${encodeURIComponent(search)}`;
      if (balanceFilter !== "all") {
        url += `&balance_status=${balanceFilter === "credit" ? "payables" : balanceFilter}`;
      }
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success" && Array.isArray(data.data)) {
        setSuppliers(data.data as Supplier[]);
      } else {
        setSuppliers([]);
      }
    } catch (err) {
      console.error("Error fetching suppliers:", err);
      setSuppliers([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, balanceFilter]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  // KPIs
  const totalPayables = suppliers
    .filter((s) => Number(s.current_balance) > 0)
    .reduce((sum, s) => sum + Number(s.current_balance), 0);

  const totalReceivables = suppliers
    .filter((s) => Number(s.current_balance) < 0)
    .reduce((sum, s) => sum + Math.abs(Number(s.current_balance)), 0);

  const netBalance = totalPayables - totalReceivables;
  const activeCount = suppliers.filter((s) => s.status === "active").length;

  const filteredSuppliers = suppliers.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.code ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (s.phone && s.phone.includes(search)) ||
      (s.tax_number && s.tax_number.includes(search));

    const bal = Number(s.current_balance);
    let matchesBalance = true;
    if (balanceFilter === "credit") {
      matchesBalance = bal > 0;
    } else if (balanceFilter === "debit") {
      matchesBalance = bal < 0;
    } else if (balanceFilter === "zero") {
      matchesBalance = bal === 0;
    }

    return matchesSearch && matchesBalance;
  });

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await authFetch("/api/suppliers", {
        method: "POST",
        body: JSON.stringify({
          name: formName.trim(),
          phone: formPhone.trim() || null,
          address: formAddress.trim() || null,
          tax_number: formTaxNumber.trim() || null,
          opening_balance: Number(formOpeningBalance) || 0,
          balance_type: formBalanceType,
          notes: formNotes.trim() || null,
          status: "active",
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") {
        setSubmitError(json.message || "تعذر حفظ المورد. يرجى مراجعة البيانات والمحاولة مرة أخرى.");
        return;
      }
      setIsAddModalOpen(false);
      setFormName("");
      setFormPhone("");
      setFormAddress("");
      setFormTaxNumber("");
      setFormOpeningBalance("0");
      setFormBalanceType("credit");
      setFormNotes("");
      await fetchSuppliers();
    } catch {
      setSubmitError("حدث خطأ في الاتصال بالخادم أثناء حفظ المورد.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/purchases" className="text-xs text-text-muted hover:text-primary transition-colors">
              المشتريات
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">دليل وسجل الموردين</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            <span>دليل وحسابات الموردين والشركات</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            إدارة بيانات الموردين، متابعة المديونيات والمستحقات، وأرصدة الدفعات المقدمة
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/suppliers/payments"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-all"
          >
            <Wallet className="w-4 h-4" />
            <span>صرف دفعة نقدية</span>
          </Link>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مورد جديد</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (Balances Summary) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Payables */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي مستحقات الموردين (دائن)</span>
            <div className="text-2xl font-black text-rose-600">
              {formatArNumber(totalPayables)} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-rose-600 font-bold flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>أرصدة دائنة مستحقة للشركات</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Total Receivables */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">دفعات مقدمة لدى الموردين (مدين)</span>
            <div className="text-2xl font-black text-primary">
              {formatArNumber(totalReceivables)} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-primary font-bold flex items-center gap-1 mt-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>أرصدة مدينة لصالح المنشأة</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#22C55E]/10 text-primary flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Net Balance */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">صافي رصيد الموردين (دائن - مدين)</span>
            <div className="text-2xl font-black text-foreground">
              {formatArNumber(netBalance)} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-text-muted font-medium block mt-1">
              صافي التزام المنشأة العام
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Active Suppliers Count */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">الموردون النشطون</span>
            <div className="text-2xl font-black text-foreground">
              {formatArNumber(activeCount)} <span className="text-xs font-normal">مورد</span>
            </div>
            <span className="text-[11px] text-primary font-bold flex items-center gap-1 mt-1">
              <UserCheck className="w-3.5 h-3.5" />
              <span>مسجلون بالدليل التجاري</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-accent text-foreground flex items-center justify-center">
            <Building2 className="w-6 h-6 text-primary" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم، الكود، الهاتف، أو الرقم الضريبي..."
              className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
            />
          </div>

          <div className="flex items-center bg-accent/60 p-1 rounded-xl border border-border">
            <button
              onClick={() => setBalanceFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "all" ? "bg-white text-primary shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              الكل ({formatArNumber(suppliers.length)})
            </button>
            <button
              onClick={() => setBalanceFilter("credit")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "credit" ? "bg-white text-rose-600 shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              مستحق للمورد (دائن)
            </button>
            <button
              onClick={() => setBalanceFilter("debit")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "debit" ? "bg-white text-primary shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              دفعة مقدمة (مدين)
            </button>
            <button
              onClick={() => setBalanceFilter("zero")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "zero" ? "bg-white text-slate-700 shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              رصيد مسوى (0)
            </button>
          </div>
        </div>

        <div className="text-xs text-text-muted font-bold">
          <span>المعروض: {formatArNumber(filteredSuppliers.length)} مورد</span>
        </div>
      </div>

      {/* Suppliers Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">كود المورد</th>
                <th className="py-3.5 px-4">اسم المورد والشركة</th>
                <th className="py-3.5 px-4">بيانات الاتصال والعنوان</th>
                <th className="py-3.5 px-4">الرقم الضريبي</th>
                <th className="py-3.5 px-4">الرصيد الافتتاحي</th>
                <th className="py-3.5 px-4">الرصيد الحالي</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل الموردين...
                  </td>
                </tr>
              ) : filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => {
                  const currentBal = Number(supplier.current_balance);
                  const openingBal = Number(supplier.opening_balance);
                  return (
                  <tr key={supplier.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-primary">{supplier.code}</td>
                    <td className="py-3.5 px-4 font-black text-foreground">
                      <Link
                        href={`/admin/suppliers/${supplier.id}`}
                        className="hover:text-primary transition-colors flex items-center gap-1.5"
                      >
                        <span>{supplier.name}</span>
                        <ChevronLeft className="w-3.5 h-3.5 text-text-muted" />
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">
                      <div className="flex flex-col gap-0.5">
                        {supplier.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-primary" />
                            {supplier.phone}
                          </span>
                        )}
                        {supplier.address && (
                          <span className="flex items-center gap-1 text-[11px]">
                            <MapPin className="w-3 h-3 text-text-muted" />
                            {supplier.address}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">{supplier.tax_number ?? "-"}</td>
                    <td className="py-3.5 px-4 font-bold text-text-muted">
                      {formatArNumber(openingBal)} {currencySymbol}
                      <span className="text-[10px] block text-text-muted/80">
                        {supplier.balance_type === "credit" ? "(دائن)" : "(مدين)"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {currentBal > 0 ? (
                        <div>
                          <span className="font-black text-sm text-rose-600 block">
                            {formatArNumber(currentBal)} {currencySymbol}
                          </span>
                          <span className="text-[10px] text-rose-600 font-bold">دائن (مستحق السداد)</span>
                        </div>
                      ) : currentBal < 0 ? (
                        <div>
                          <span className="font-black text-sm text-primary block">
                            {formatArNumber(Math.abs(currentBal))} {currencySymbol}
                          </span>
                          <span className="text-[10px] text-primary font-bold">مدين (دفعة مقدمة)</span>
                        </div>
                      ) : (
                        <div>
                          <span className="font-black text-sm text-slate-600 block">0.00 {currencySymbol}</span>
                          <span className="text-[10px] text-text-muted">الحساب مسوى بالكامل</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#22C55E]/10 text-primary border border-[#22C55E]/20">
                        {supplier.status === "inactive" ? "غير نشط" : "نشط"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Link
                          href={`/admin/suppliers/${supplier.id}`}
                          className="inline-flex items-center gap-1 bg-primary/10 hover:bg-primary/20 text-primary px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                          title="عرض كشف الحساب والملف"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>كشف الحساب</span>
                        </Link>
                        <Link
                          href={`/admin/suppliers/payments?supplier_id=${supplier.id}`}
                          className="inline-flex items-center gap-1 bg-[#22C55E]/10 hover:bg-[#22C55E]/20 text-primary px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                          title="صرف دفعة نقدية فورية"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>صرف</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <Building2 className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">
                      {suppliers.length === 0 ? "لا يوجد موردون مسجلون بعد" : "لا يوجد موردون مطابقون للبحث"}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Supplier Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">إضافة مورد أو شركة جديدة</h3>
                  <p className="text-xs text-text-muted">تسجيل بيانات المورد والرصيد الافتتاحي</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSupplier} className="p-6 overflow-y-auto space-y-4 text-xs">
              {submitError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 font-bold">
                  {submitError}
                </div>
              )}

              <div>
                <label className="font-bold text-foreground block mb-1">اسم المورد أو الشركة التجاري *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="أدخل الاسم التجاري للمورد أو الشركة"
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-foreground block mb-1">رقم الهاتف والتواصل</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="رقم الهاتف"
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium text-right focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">الرقم الضريبي للمنشأة</label>
                  <input
                    type="text"
                    value={formTaxNumber}
                    onChange={(e) => setFormTaxNumber(e.target.value)}
                    placeholder="الرقم الضريبي (اختياري)"
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">العنوان والمقر الرئيسي</label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="المدينة، المنطقة أو العنوان التفصيلي..."
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-accent/20 p-4 rounded-xl border border-border">
                <div>
                  <label className="font-bold text-foreground block mb-1">الرصيد الافتتاحي ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formOpeningBalance}
                    onChange={(e) => setFormOpeningBalance(e.target.value)}
                    className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">طبيعة الرصيد الافتتاحي</label>
                  <select
                    value={formBalanceType}
                    onChange={(e) => setFormBalanceType(e.target.value as SupplierBalanceType)}
                    className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="credit">دائن (مستحق للمورد)</option>
                    <option value="debit">مدين (دفعة مقدمة لصالح المنشأة)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">ملاحظات وشروط التوريد</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="شروط السداد، مدة الآجل، ومواعيد التوريد..."
                  className="w-full bg-accent/40 border border-border rounded-xl p-3 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="border-t border-border pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2 rounded-xl font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary text-white px-5 py-2 rounded-xl font-bold hover:bg-primary/90 disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الحفظ..." : "حفظ المورد"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
