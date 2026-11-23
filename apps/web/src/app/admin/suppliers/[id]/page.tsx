"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Building2,
  Phone,
  MapPin,
  FileText,
  DollarSign,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Wallet,
  Receipt,
  RotateCcw,
  Printer,
  ChevronRight,
  Plus,
  ArrowRight,
  Calendar,
  ShieldCheck,
} from "lucide-react";
import type { Supplier } from "@/lib/domain-types";

interface LedgerEntry {
  id: string;
  date: string;
  type: "opening_balance" | "purchase_invoice" | "supplier_payment" | "purchase_return";
  document_number: string;
  description: string;
  credit: number; // له / دائن (يزيد التزام المحل)
  debit: number; // عليه / مدين (يسدد أو يقلل الالتزام)
  balance: number; // الرصيد التراكمي
}

export default function SupplierProfilePage() {
  const params = useParams();
  const [activeTab, setActiveTab] = useState<"statement" | "invoices" | "payments" | "returns">("statement");

  const supplier: Supplier = {
    id: Number(params.id) || 1,
    code: "SUP-001",
    name: "شركة المراعي لمنتجات الألبان",
    phone: "+20 100 234 5678",
    address: "المنطقة الصناعية، العبور، القاهرة",
    tax_number: "200-345-981",
    opening_balance: 15000,
    balance_type: "credit",
    current_balance: 24730,
    notes: "مورد رئيسي لجميع منتجات الألبان والأجبان والعصائر. شروط السداد: آجل 30 يوم من تاريخ الفاتورة.",
    status: "active",
    invoices_count: 8,
    payments_count: 5,
    returns_count: 1,
  };

  const ledgerEntries: LedgerEntry[] = [
    {
      id: "1",
      date: "2026-11-01",
      type: "opening_balance",
      document_number: "OB-SUP-001",
      description: "رصيد افتتاحي مرحل (دائن - مستحق للمورد)",
      credit: 15000.0,
      debit: 0.0,
      balance: 15000.0,
    },
    {
      id: "2",
      date: "2026-11-08",
      type: "purchase_invoice",
      document_number: "PINV-20261108-0001",
      description: "فاتورة شراء ألبان وأجبان أسبوعية",
      credit: 18500.0,
      debit: 0.0,
      balance: 33500.0,
    },
    {
      id: "3",
      date: "2026-11-08",
      type: "supplier_payment",
      document_number: "PAY-PINV-20261108",
      description: "دفعة مسددة فورية مع الفاتورة من الخزينة الرئيسية",
      credit: 0.0,
      debit: 10000.0,
      balance: 23500.0,
    },
    {
      id: "4",
      date: "2026-11-15",
      type: "supplier_payment",
      document_number: "SPAY-20261115-0001",
      description: "سند صرف دفعة نقدية إضافية بشيك بنكي",
      credit: 0.0,
      debit: 5000.0,
      balance: 18500.0,
    },
    {
      id: "5",
      date: "2026-11-23",
      type: "purchase_invoice",
      document_number: "PINV-20261123-0001",
      description: "فاتورة شراء واردة - فرع النرجس",
      credit: 21170.0,
      debit: 0.0,
      balance: 39670.0,
    },
    {
      id: "6",
      date: "2026-11-23",
      type: "supplier_payment",
      document_number: "PAY-PINV-20261123",
      description: "دفعة نقدية مسددة فورية مع فاتورة الاستلام",
      credit: 0.0,
      debit: 10000.0,
      balance: 29670.0,
    },
    {
      id: "7",
      date: "2026-11-23",
      type: "purchase_return",
      document_number: "PRET-20261123-0001",
      description: "مرتجع بضاعة معيبة (6 كراتين حليب) إضافة للحساب",
      credit: 0.0,
      debit: 1440.0,
      balance: 28230.0,
    },
  ];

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
          <p className="text-xs text-text-muted mt-1">كود المورد: {supplier.code} • الرقم الضريبي: {supplier.tax_number}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/suppliers/payments?supplier_id=${supplier.id}`}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-all"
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
              <span className="font-bold text-foreground">{supplier.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-text-muted">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              <span>{supplier.address}</span>
            </div>
            <div className="flex items-center gap-2 text-text-muted">
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>ملف ضريبي: {supplier.tax_number}</span>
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
            {supplier.current_balance > 0 ? (
              <div>
                <div className="text-3xl font-black text-rose-600">
                  {supplier.current_balance.toLocaleString("ar-EG")}{" "}
                  <span className="text-xs font-normal">ج.م</span>
                </div>
                <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                  <AlertCircle className="w-3.5 h-3.5" />
                  عليا له (مستحق السداد للمورد)
                </span>
              </div>
            ) : supplier.current_balance < 0 ? (
              <div>
                <div className="text-3xl font-black text-emerald-600">
                  {Math.abs(supplier.current_balance).toLocaleString("ar-EG")}{" "}
                  <span className="text-xs font-normal">ج.م</span>
                </div>
                <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ليا عنده (دفعة مقدمة مسجلة)
                </span>
              </div>
            ) : (
              <div>
                <div className="text-3xl font-black text-slate-700">0.00 ج.م</div>
                <span className="text-xs text-text-muted block mt-2">الحساب مسوى بالكامل</span>
              </div>
            )}
          </div>

          <div className="text-xs text-text-muted pt-3 border-t border-border mt-3">
            الرصيد الافتتاحي:{" "}
            <span className="font-bold text-foreground">
              {supplier.opening_balance.toLocaleString("ar-EG")} ج.م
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
              <span className="font-black text-base text-foreground">{supplier.invoices_count}</span>
            </div>
            <div className="bg-accent/40 p-2.5 rounded-xl border border-border">
              <span className="text-text-muted block text-[11px] mb-1">سندات الصرف</span>
              <span className="font-black text-base text-emerald-600">{supplier.payments_count}</span>
            </div>
            <div className="bg-accent/40 p-2.5 rounded-xl border border-border">
              <span className="text-text-muted block text-[11px] mb-1">المرتجعات</span>
              <span className="font-black text-base text-rose-600">{supplier.returns_count}</span>
            </div>
          </div>
          <div className="text-[11px] text-text-muted flex items-center gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>حساب موثق وملتزم بجدول السداد</span>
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
          فواتير المشتريات ({supplier.invoices_count})
        </button>
        <button
          onClick={() => setActiveTab("payments")}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === "payments"
              ? "bg-primary text-white shadow-sm"
              : "bg-white text-text-muted border border-border hover:bg-accent"
          }`}
        >
          سندات الصرف النقدية ({supplier.payments_count})
        </button>
      </div>

      {/* Tab Content: Chronological Ledger Statement */}
      {activeTab === "statement" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="p-4 bg-accent/30 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-primary" />
              <h3 className="font-black text-xs text-foreground">
                كشف حركة الحساب اليومي والتراكمي (Chronological Statement)
              </h3>
            </div>
            <span className="text-xs font-bold text-text-muted">
              الرصيد الختامي:{" "}
              <span className="font-black text-rose-600">
                {supplier.current_balance.toLocaleString("ar-EG")} ج.م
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
                {ledgerEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3 px-4 text-text-muted font-mono">{entry.date}</td>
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
                      {entry.type === "supplier_payment" && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
                          سند صرف دفعة
                        </span>
                      )}
                      {entry.type === "purchase_return" && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600">
                          مرتجع شراء
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-foreground">
                      {entry.document_number}
                    </td>
                    <td className="py-3 px-4 text-foreground font-medium">{entry.description}</td>
                    <td className="py-3 px-4 font-bold text-rose-600">
                      {entry.credit > 0 ? `${entry.credit.toLocaleString("ar-EG")} ج.م` : "-"}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-600">
                      {entry.debit > 0 ? `${entry.debit.toLocaleString("ar-EG")} ج.م` : "-"}
                    </td>
                    <td className="py-3 px-4 font-black text-foreground">
                      {entry.balance.toLocaleString("ar-EG")} ج.م
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Invoices */}
      {activeTab === "invoices" && (
        <div className="bg-white p-6 rounded-2xl border border-border shadow-sm text-xs text-text-muted text-center space-y-2">
          <Receipt className="w-8 h-8 text-primary mx-auto mb-1" />
          <p className="font-bold text-foreground">فواتير الشراء المسجلة للمورد</p>
          <p>تم إدراج جميع الفواتير الواردة بالتفصيل داخل كشف الحساب التراكمي الشامل أعلاه.</p>
          <Link
            href="/admin/purchases/invoices"
            className="inline-flex items-center gap-1 text-primary font-bold hover:underline mt-2"
          >
            <span>الانتقال لسجل فواتير المشتريات العام</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Tab Content: Payments */}
      {activeTab === "payments" && (
        <div className="bg-white p-6 rounded-2xl border border-border shadow-sm text-xs text-text-muted text-center space-y-2">
          <Wallet className="w-8 h-8 text-emerald-600 mx-auto mb-1" />
          <p className="font-bold text-foreground">سندات الصرف والمدفوعات</p>
          <p>يمكنك استخراج وطباعة أي سند صرف نقدي من شاشة سندات الصرف المخصصة.</p>
          <Link
            href={`/admin/suppliers/payments?supplier_id=${supplier.id}`}
            className="inline-flex items-center gap-1 text-emerald-600 font-bold hover:underline mt-2"
          >
            <span>الانتقال لشاشة صرف دفعات الموردين</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
