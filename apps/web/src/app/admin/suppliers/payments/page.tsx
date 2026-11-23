"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Wallet,
  Plus,
  Search,
  Building2,
  Calendar,
  CheckCircle2,
  Printer,
  X,
  CreditCard,
  Eye,
  FileCheck2,
  DollarSign,
  AlertCircle,
} from "lucide-react";
import type { SupplierPayment, SupplierPaymentMethod } from "@/lib/domain-types";

const INITIAL_PAYMENTS: SupplierPayment[] = [
  {
    id: 1,
    payment_number: "SPAY-20261123-0001",
    supplier_id: 1,
    safe_id: 1,
    amount: 10000.0,
    payment_method: "cash",
    payment_date: "2026-11-23",
    reference_number: "REC-9941",
    notes: "دفعة نقدية مسددة تحت حساب شحنة الألبان الأسبوعية",
    supplier: {
      id: 1,
      code: "SUP-001",
      name: "شركة المراعي لمنتجات الألبان",
      opening_balance: 15000,
      balance_type: "credit",
      current_balance: 24730,
      status: "active",
    },
    safe: {
      id: 1,
      name: "الخزينة الرئيسية",
      current_balance: 45000,
    },
    creator: { id: 1, name: "مسؤول الخزينة" },
  },
  {
    id: 2,
    payment_number: "SPAY-20261122-0002",
    supplier_id: 2,
    safe_id: 2,
    amount: 38820.0,
    payment_method: "bank_transfer",
    payment_date: "2026-11-22",
    reference_number: "BNK-TRF-88219",
    notes: "تحويل بنكي كامل لفاتورة اللحوم المجمدة",
    supplier: {
      id: 2,
      code: "SUP-002",
      name: "مجموعة الأهرام للمواد الغذائية واللحوم",
      opening_balance: 0,
      balance_type: "credit",
      current_balance: 0,
      status: "active",
    },
    safe: {
      id: 2,
      name: "حساب بنك مصر التجاري",
      current_balance: 180000,
    },
    creator: { id: 1, name: "مسؤول الخزينة" },
  },
  {
    id: 3,
    payment_number: "SPAY-20261115-0003",
    supplier_id: 3,
    safe_id: 1,
    amount: 5000.0,
    payment_method: "cash",
    payment_date: "2026-11-15",
    reference_number: "CASH-REC-112",
    notes: "سداد جزء من مديونية الزيوت السابقة",
    supplier: {
      id: 3,
      code: "SUP-003",
      name: "شركة النور للزيوت والسلع الاستهلاكية",
      opening_balance: 8000,
      balance_type: "credit",
      current_balance: 22600,
      status: "active",
    },
    safe: {
      id: 1,
      name: "الخزينة الرئيسية",
      current_balance: 45000,
    },
    creator: { id: 1, name: "كاشير الوردية" },
  },
];

export default function SupplierPaymentsPage() {
  const [payments, setPayments] = useState<SupplierPayment[]>(INITIAL_PAYMENTS);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [isDisburseModalOpen, setIsDisburseModalOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<SupplierPayment | null>(null);

  // Form State
  const [formSupplierId, setFormSupplierId] = useState("1");
  const [formSafeId, setFormSafeId] = useState("1");
  const [formAmount, setFormAmount] = useState("5000");
  const [formMethod, setFormMethod] = useState<SupplierPaymentMethod>("cash");
  const [formRefNumber, setFormRefNumber] = useState("");
  const [formNotes, setFormNotes] = useState("");

  const filtered = payments.filter((p) => {
    const matchesSearch =
      p.payment_number.toLowerCase().includes(search.toLowerCase()) ||
      p.supplier?.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.reference_number && p.reference_number.toLowerCase().includes(search.toLowerCase()));

    const matchesMethod = methodFilter === "all" || p.payment_method === methodFilter;

    return matchesSearch && matchesMethod;
  });

  const totalDisbursed = payments.reduce((sum, p) => sum + p.amount, 0);

  const handleDisburse = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(formAmount) || 0;

    const newPayment: SupplierPayment = {
      id: Date.now(),
      payment_number: `SPAY-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-0004`,
      supplier_id: Number(formSupplierId),
      safe_id: Number(formSafeId),
      amount: amountNum,
      payment_method: formMethod,
      payment_date: new Date().toISOString().split("T")[0],
      reference_number: formRefNumber,
      notes: formNotes,
      supplier: {
        id: Number(formSupplierId),
        code: "SUP-001",
        name: "شركة المراعي لمنتجات الألبان",
        opening_balance: 15000,
        balance_type: "credit",
        current_balance: 19730,
        status: "active",
      },
      safe: {
        id: Number(formSafeId),
        name: formSafeId === "1" ? "الخزينة الرئيسية" : "حساب بنك مصر التجاري",
        current_balance: 40000,
      },
      creator: { id: 1, name: "مسؤول الخزينة" },
    };

    setPayments([newPayment, ...payments]);
    setIsDisburseModalOpen(false);
    setReceiptPayment(newPayment);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/purchases" className="text-xs text-text-muted hover:text-primary transition-colors">
              المشتريات والموردين
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">سندات صرف دفعات الموردين</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" />
            <span>سندات صرف نقدية ومدفوعات الموردين</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            صرف دفعات نقدية وبنكية من الخزائن والخصم المباشر من مديونية الموردين مع إيصالات رسمية
          </p>
        </div>

        <button
          onClick={() => setIsDisburseModalOpen(true)}
          className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>صرف دفعة نقدية جديدة لمورد</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي المدفوعات المنصرفة</span>
            <div className="text-2xl font-black text-emerald-600">
              {totalDisbursed.toLocaleString("ar-EG")} <span className="text-xs font-normal">ج.م</span>
            </div>
            <span className="text-[11px] text-text-muted block mt-1">عبر كافة الخزائن والحسابات</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">عدد سندات الصرف</span>
            <div className="text-2xl font-black text-foreground">
              {payments.length} <span className="text-xs font-normal">سند</span>
            </div>
            <span className="text-[11px] text-emerald-600 font-bold block mt-1">موثقة ومرحلة بالدفاتر</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <FileCheck2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">الخزائن النشطة للسداد</span>
            <div className="text-2xl font-black text-foreground">2 خزائن / حسابات</div>
            <span className="text-[11px] text-text-muted block mt-1">الخزينة الرئيسية + بنك مصر</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-accent text-foreground flex items-center justify-center">
            <Wallet className="w-6 h-6 text-primary" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم السند، اسم المورد، أو الرقم المرجعي..."
              className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">كافة طرق الصرف</option>
            <option value="cash">نقداً من الخزينة</option>
            <option value="bank_transfer">تحويل بنكي</option>
            <option value="check">شيك بنكي</option>
          </select>
        </div>

        <div className="text-xs text-text-muted font-bold">
          <span>المعروض: {filtered.length} سند صرف</span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم السند</th>
                <th className="py-3.5 px-4">تاريخ الصرف</th>
                <th className="py-3.5 px-4">المورد المصروف له</th>
                <th className="py-3.5 px-4">الخزينة المسدد منها</th>
                <th className="py-3.5 px-4">المبلغ المنصرف</th>
                <th className="py-3.5 px-4">طريقة الصرف</th>
                <th className="py-3.5 px-4">الرقم المرجعي / الشيك</th>
                <th className="py-3.5 px-4">القائم بالصرف</th>
                <th className="py-3.5 px-4 text-center">الإيصال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length > 0 ? (
                filtered.map((pay) => (
                  <tr key={pay.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{pay.payment_number}</td>
                    <td className="py-3.5 px-4 text-text-muted font-mono">{pay.payment_date}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <Link href={`/admin/suppliers/${pay.supplier_id}`} className="hover:text-primary">
                        {pay.supplier?.name}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-emerald-600 font-bold">{pay.safe?.name}</td>
                    <td className="py-3.5 px-4 font-black text-sm text-foreground">
                      {pay.amount.toLocaleString("ar-EG")} ج.م
                    </td>
                    <td className="py-3.5 px-4">
                      {pay.payment_method === "cash" && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/10 text-emerald-600">
                          نقداً
                        </span>
                      )}
                      {pay.payment_method === "bank_transfer" && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-primary/10 text-primary">
                          تحويل بنكي
                        </span>
                      )}
                      {pay.payment_method === "check" && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/10 text-amber-600">
                          شيك بنكي
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-text-muted font-mono">{pay.reference_number ?? "-"}</td>
                    <td className="py-3.5 px-4 text-text-muted">{pay.creator?.name ?? "مسؤول الخزينة"}</td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setReceiptPayment(pay)}
                        className="inline-flex items-center gap-1 bg-accent hover:bg-accent/80 text-foreground px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                        title="طباعة إيصال السند الرسمي"
                      >
                        <Printer className="w-3.5 h-3.5 text-primary" />
                        <span>إيصال</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted">
                    <Wallet className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد سندات صرف مطابقة للبحث</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Disburse Modal */}
      {isDisburseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">صرف دفعة نقدية لمورد</h3>
                  <p className="text-xs text-text-muted">خصم نقدية من الخزينة وتخفيض مديونية المورد الدائنة</p>
                </div>
              </div>
              <button
                onClick={() => setIsDisburseModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisburse} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="font-bold text-foreground block mb-1">المورد المصروف له *</label>
                <select
                  value={formSupplierId}
                  onChange={(e) => setFormSupplierId(e.target.value)}
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="1">شركة المراعي لمنتجات الألبان (المديونية: 24,730 ج.م)</option>
                  <option value="2">مجموعة الأهرام للمواد الغذائية (المديونية: 0.00 ج.م)</option>
                  <option value="3">شركة النور للزيوت والسلع (المديونية: 22,600 ج.م)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-foreground block mb-1">الخزينة المسدد منها *</label>
                  <select
                    value={formSafeId}
                    onChange={(e) => setFormSafeId(e.target.value)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="1">الخزينة الرئيسية (رصيد: 45,000 ج.م)</option>
                    <option value="2">حساب بنك مصر التجاري (رصيد: 180,000 ج.م)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">طريقة الصرف *</label>
                  <select
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value as any)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="cash">نقداً من الخزينة</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="check">شيك بنكي</option>
                    <option value="card">بطاقة دفع</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-foreground">المبلغ المنصرف (ج.م) *</label>
                  <button
                    type="button"
                    onClick={() => setFormAmount("24730")}
                    className="text-[11px] text-primary font-bold hover:underline"
                  >
                    سداد كامل المديونية (24,730 ج.م)
                  </button>
                </div>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-base font-black text-emerald-600 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">الرقم المرجعي / رقم الشيك أو الإشعار</label>
                <input
                  type="text"
                  value={formRefNumber}
                  onChange={(e) => setFormRefNumber(e.target.value)}
                  placeholder="مثال: CHK-9901 أو إشعار تحويل رقم..."
                  className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">البيان والشرح</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="بيان سبب الصرف..."
                  className="w-full bg-accent/40 border border-border rounded-xl p-3 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="border-t border-border pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDisburseModalOpen(false)}
                  className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2 rounded-xl font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 text-white px-5 py-2 rounded-xl font-bold hover:bg-emerald-700"
                >
                  تأكيد وصرف السند
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-border shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between bg-accent/30">
              <span className="font-bold text-xs text-foreground">معاينة إيصال سند الصرف</span>
              <button
                onClick={() => setReceiptPayment(null)}
                className="p-1.5 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Receipt Layout */}
            <div className="p-8 space-y-6 text-xs text-foreground bg-white" id="printable-receipt">
              {/* Receipt Header */}
              <div className="text-center border-b border-dashed border-border pb-4 space-y-1">
                <h2 className="text-lg font-black text-foreground">سند صرف نقدية لمورد</h2>
                <div className="text-text-muted font-mono">{receiptPayment.payment_number}</div>
                <div className="text-[11px] text-text-muted">
                  بتاريخ: {receiptPayment.payment_date}
                </div>
              </div>

              {/* Receipt Body */}
              <div className="space-y-3">
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-text-muted">يصرف إلى السادة /</span>
                  <span className="font-bold text-base">{receiptPayment.supplier?.name}</span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-text-muted">مبلغ وقدره /</span>
                  <span className="font-black text-base text-emerald-600">
                    {receiptPayment.amount.toLocaleString("ar-EG")} ج.م
                  </span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-text-muted">خصماً من /</span>
                  <span className="font-bold">{receiptPayment.safe?.name}</span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-text-muted">طريقة الدفع /</span>
                  <span className="font-bold">
                    {receiptPayment.payment_method === "cash"
                      ? "نقداً من الخزينة"
                      : receiptPayment.payment_method === "bank_transfer"
                      ? "تحويل بنكي"
                      : "شيك بنكي"}
                  </span>
                </div>
                {receiptPayment.reference_number && (
                  <div className="flex justify-between border-b border-border/50 pb-2">
                    <span className="text-text-muted">الرقم المرجعي / الشيك:</span>
                    <span className="font-mono font-bold">{receiptPayment.reference_number}</span>
                  </div>
                )}
                {receiptPayment.notes && (
                  <div className="flex justify-between border-b border-border/50 pb-2">
                    <span className="text-text-muted">وذلك عن /</span>
                    <span>{receiptPayment.notes}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1">
                  <span className="text-text-muted">المتبقي في حساب المورد /</span>
                  <span className="font-bold text-rose-600">
                    {receiptPayment.supplier?.current_balance?.toLocaleString("ar-EG") ?? "0.00"} ج.م
                  </span>
                </div>
              </div>

              {/* Signatures */}
              <div className="pt-8 border-t border-dashed border-border grid grid-cols-2 text-center text-xs">
                <div>
                  <span className="text-text-muted block mb-6">أمين الخزينة / الصراف</span>
                  <span className="font-bold text-foreground">
                    {receiptPayment.creator?.name ?? "مسؤول الخزينة"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block mb-6">المستلم / مندوب المورد</span>
                  <span className="text-text-muted">.............................</span>
                </div>
              </div>
            </div>

            {/* Receipt Modal Footer */}
            <div className="p-4 border-t border-border bg-accent/20 flex justify-end gap-2">
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة السند</span>
              </button>
              <button
                onClick={() => setReceiptPayment(null)}
                className="bg-accent text-foreground px-4 py-2 rounded-xl text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
