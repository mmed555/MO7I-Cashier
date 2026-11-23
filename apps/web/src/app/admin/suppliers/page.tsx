"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  Search,
  Phone,
  MapPin,
  FileText,
  DollarSign,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Wallet,
  Eye,
  Edit2,
  X,
  CreditCard,
  ChevronLeft,
  Receipt,
  UserCheck,
} from "lucide-react";
import type { Supplier, SupplierSummaryKPIs, SupplierBalanceType } from "@/lib/domain-types";

const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 1,
    code: "SUP-001",
    name: "شركة المراعي لمنتجات الألبان",
    phone: "+20 100 234 5678",
    address: "المنطقة الصناعية، العبور، القاهرة",
    tax_number: "200-345-981",
    opening_balance: 15000,
    balance_type: "credit",
    current_balance: 24730, // عليا كام (Credit: store owes supplier)
    notes: "مورد رئيسي لجميع مشتقات الحليب والأجبان والعصائر",
    status: "active",
    invoices_count: 8,
    payments_count: 5,
    returns_count: 1,
  },
  {
    id: 2,
    code: "SUP-002",
    name: "مجموعة الأهرام للمواد الغذائية واللحوم",
    phone: "+20 111 889 4433",
    address: "المنطقة الاستثمارية، العاشر من رمضان",
    tax_number: "198-442-771",
    opening_balance: 0,
    balance_type: "credit",
    current_balance: 0, // رصيد مسوى 0
    notes: "مورد اللحوم المستوردة والمصنعات الغذائية المجمدة",
    status: "active",
    invoices_count: 12,
    payments_count: 12,
    returns_count: 0,
  },
  {
    id: 3,
    code: "SUP-003",
    name: "شركة النور للزيوت والسلع الاستهلاكية",
    phone: "+20 122 765 4321",
    address: "سوق الجملة، السادس من أكتوبر",
    tax_number: "301-889-112",
    opening_balance: 8000,
    balance_type: "credit",
    current_balance: 22600, // عليا كام
    notes: "توريد السمن والزيوت والمكرونات ومواد التعبئة",
    status: "active",
    invoices_count: 4,
    payments_count: 2,
    returns_count: 0,
  },
  {
    id: 4,
    code: "SUP-004",
    name: "مؤسسة البركة لتوريدات السكر والأرز",
    phone: "+20 106 332 1199",
    address: "كوم حمادة، البحيرة",
    tax_number: "411-998-334",
    opening_balance: 5000,
    balance_type: "debit",
    current_balance: -5000, // ليا كام (Debit: supplier owes store / advance payment)
    notes: "دفعة مقدمة تحت حساب شحنة أرز بلدي عريض الحبة",
    status: "active",
    invoices_count: 1,
    payments_count: 2,
    returns_count: 0,
  },
];

export default function SuppliersDirectoryPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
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

  // KPIs
  const totalPayables = suppliers
    .filter((s) => s.current_balance > 0)
    .reduce((sum, s) => sum + s.current_balance, 0);

  const totalReceivables = suppliers
    .filter((s) => s.current_balance < 0)
    .reduce((sum, s) => sum + Math.abs(s.current_balance), 0);

  const netBalance = totalPayables - totalReceivables;
  const activeCount = suppliers.filter((s) => s.status === "active").length;

  const filteredSuppliers = suppliers.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      (s.phone && s.phone.includes(search)) ||
      (s.tax_number && s.tax_number.includes(search));

    let matchesBalance = true;
    if (balanceFilter === "credit") {
      matchesBalance = s.current_balance > 0;
    } else if (balanceFilter === "debit") {
      matchesBalance = s.current_balance < 0;
    } else if (balanceFilter === "zero") {
      matchesBalance = s.current_balance === 0;
    }

    return matchesSearch && matchesBalance;
  });

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const count = suppliers.length + 1;
    const code = `SUP-${String(count).padStart(3, "0")}`;
    const opening = Number(formOpeningBalance) || 0;
    const current = formBalanceType === "debit" ? -opening : opening;

    const newSupplier: Supplier = {
      id: Date.now(),
      code,
      name: formName,
      phone: formPhone,
      address: formAddress,
      tax_number: formTaxNumber,
      opening_balance: opening,
      balance_type: formBalanceType,
      current_balance: current,
      notes: formNotes,
      status: "active",
      invoices_count: 0,
      payments_count: 0,
      returns_count: 0,
    };

    setSuppliers([newSupplier, ...suppliers]);
    setIsAddModalOpen(false);
    setFormName("");
    setFormPhone("");
    setFormAddress("");
    setFormTaxNumber("");
    setFormOpeningBalance("0");
    setFormNotes("");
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
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-all"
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
        {/* Card 1: Total Payables (عليا كام) */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي المديونيات للموردين (عليا كام)</span>
            <div className="text-2xl font-black text-rose-600">
              {totalPayables.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-rose-600 font-bold flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>أرصدة دائنة مستحقة للشركات</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Total Receivables (ليا كام) */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">دفعات مقدمة ومستحقات (ليا كام)</span>
            <div className="text-2xl font-black text-emerald-600">
              {totalReceivables.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 mt-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>أرصدة مدينة لصالح المنشأة</span>
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Net Balance */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">صافي رصيد الموردين (عليا - ليا)</span>
            <div className="text-2xl font-black text-foreground">
              {netBalance.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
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
              {activeCount} <span className="text-xs font-normal">مورد</span>
            </div>
            <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 mt-1">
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
              الكل ({suppliers.length})
            </button>
            <button
              onClick={() => setBalanceFilter("credit")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "credit" ? "bg-white text-rose-600 shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              عليا فلوس (دائن)
            </button>
            <button
              onClick={() => setBalanceFilter("debit")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                balanceFilter === "debit" ? "bg-white text-emerald-600 shadow-sm" : "text-text-muted hover:text-foreground"
              }`}
            >
              ليا فلوس (مدين)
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
          <span>المعروض: {filteredSuppliers.length} مورد</span>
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
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => (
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
                      {supplier.opening_balance.toLocaleString("ar-EG")} ج.م
                      <span className="text-[10px] block text-text-muted/80">
                        {supplier.balance_type === "credit" ? "(دائن)" : "(مدين)"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {supplier.current_balance > 0 ? (
                        <div>
                          <span className="font-black text-sm text-rose-600 block">
                            {supplier.current_balance.toLocaleString("ar-EG")} ج.م
                          </span>
                          <span className="text-[10px] text-rose-600 font-bold">عليا له (مستحق السداد)</span>
                        </div>
                      ) : supplier.current_balance < 0 ? (
                        <div>
                          <span className="font-black text-sm text-emerald-600 block">
                            {Math.abs(supplier.current_balance).toLocaleString("ar-EG")} ج.م
                          </span>
                          <span className="text-[10px] text-emerald-600 font-bold">ليا عنده (دفعة مقدمة)</span>
                        </div>
                      ) : (
                        <div>
                          <span className="font-black text-sm text-slate-600 block">0.00 ج.م</span>
                          <span className="text-[10px] text-text-muted">الحساب مسوى بالكامل</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                        نشط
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
                          className="inline-flex items-center gap-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                          title="صرف دفعة نقدية فورية"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>صرف</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <Building2 className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا يوجد موردون مطابقون للبحث</p>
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
              <div>
                <label className="font-bold text-foreground block mb-1">اسم المورد أو الشركة التجاري *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: شركة المراعي للصناعات الغذائية"
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-foreground block mb-1">رقم الهاتف والتواصل</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="010XXXXXXXX"
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">الرقم الضريبي للمنشأة</label>
                  <input
                    type="text"
                    value={formTaxNumber}
                    onChange={(e) => setFormTaxNumber(e.target.value)}
                    placeholder="XXX-XXX-XXX"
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
                  placeholder="المدينة، المنطقة الصناعية أو الشارع..."
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-accent/20 p-4 rounded-xl border border-border">
                <div>
                  <label className="font-bold text-foreground block mb-1">الرصيد الافتتاحي (ج.م)</label>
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
                    onChange={(e) => setFormBalanceType(e.target.value as any)}
                    className="w-full bg-white border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="credit">دائن (مستحق للمورد - عليا فلوس)</option>
                    <option value="debit">مدين (دفعة مقدمة - ليا فلوس)</option>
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
                  className="bg-primary text-white px-5 py-2 rounded-xl font-bold hover:bg-primary/90"
                >
                  حفظ المورد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
