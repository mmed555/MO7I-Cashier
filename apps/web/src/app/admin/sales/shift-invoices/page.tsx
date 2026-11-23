"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Clock,
  Search,
  Filter,
  Eye,
  Printer,
  RotateCcw,
  CheckCircle2,
  XCircle,
  ArrowRight,
  DollarSign,
  CreditCard,
  AlertCircle,
  Download,
  Building2,
  User,
  ShieldAlert,
  Wallet
} from "lucide-react";

export default function ShiftSalesInvoicesViewerPage() {
  const [cashierFilter, setCashierFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Shift Info
  const shiftInfo = {
    shiftNumber: "SHIFT-20260918-01",
    cashierName: "محمد أحمد (كاشير رئيسي)",
    openedAt: "اليوم 08:00 صباحاً",
    openingBalance: 500.00,
    totalSales: 3450.00,
    totalCash: 2400.00,
    totalCard: 850.00,
    totalCredit: 200.00,
    totalRefunds: 150.00,
    currentDrawerCash: 2750.00, // 500 opening + 2400 cash - 150 refunds
    invoicesCount: 28,
  };

  const shiftInvoices = [
    { id: "INV-20260918-0842", time: "16:42:15", cashier: "محمد أحمد", customer: "عميل نقدي يومي", items: 4, payment: "نقدي", total: 345.50, status: "completed" },
    { id: "INV-20260918-0841", time: "16:38:00", cashier: "محمد أحمد", customer: "محمود حسن", items: 2, payment: "فيزا", total: 120.00, status: "completed" },
    { id: "INV-20260918-0840", time: "16:25:30", cashier: "سارة محمود", customer: "شركة الأمل", items: 12, payment: "آجل", total: 1230.00, status: "completed" },
    { id: "INV-20260918-0839", time: "16:10:12", cashier: "سارة محمود", customer: "طارق سليم", items: 3, payment: "نقدي", total: 220.00, status: "completed" },
    { id: "RET-20260918-0012", time: "15:55:00", cashier: "محمد أحمد", customer: "عميل عام", items: 1, payment: "مرتجع نقدي", total: -75.00, status: "return" },
  ];

  const filtered = shiftInvoices.filter((inv) => {
    const matchesCashier = cashierFilter === "all" || inv.cashier === cashierFilter;
    const matchesPayment = paymentFilter === "all" || inv.payment.includes(paymentFilter);
    const matchesSearch = search === "" || inv.id.includes(search) || inv.customer.includes(search);
    return matchesCashier && matchesPayment && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & SHIFT BADGE */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-foreground">
                فواتير مبيعات الوردية النشطة ({shiftInfo.shiftNumber})
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 animate-pulse">
                وردية نشطة 🟢
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              متابعة فواتير الوردية الحالية، نقدية الدرج، ومطابقة تقرير الإغلاق Z-Report
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => alert("جاري طباعة تقرير الوردية المصغر X-Report...")}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-foreground rounded-xl text-xs font-bold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة تقرير X-Report</span>
          </button>
          <button
            onClick={() => alert("تأكيد إغلاق الوردية وطباعة تقرير Z-Report النهائي...")}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all"
          >
            <Clock className="w-4 h-4" />
            <span>إغلاق الوردية (Z-Report)</span>
          </button>
        </div>
      </div>

      {/* 2. SHIFT FINANCIAL TILES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>نقدية الدرج الفعلية</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700">
            {shiftInfo.currentDrawerCash.toFixed(2)} ج.م
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            افتتاحي ({shiftInfo.openingBalance}) + كاش ({shiftInfo.totalCash}) - مرتجع ({shiftInfo.totalRefunds})
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>إجمالي المبيعات بالوردية</span>
            <DollarSign className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-foreground">
            {shiftInfo.totalSales.toFixed(2)} ج.م
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            {shiftInfo.invoicesCount} فاتورة منفذة
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>مدفوعات الفيزا والشبكة</span>
            <CreditCard className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-blue-700">
            {shiftInfo.totalCard.toFixed(2)} ج.م
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            محصل عبر نقاط البيع الإلكترونية
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>المرتجعات النقدية</span>
            <RotateCcw className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-xl font-black text-red-600">
            -{shiftInfo.totalRefunds.toFixed(2)} ج.م
          </div>
          <div className="text-[10px] text-red-700 mt-1">
            مخصومة من نقدية الدرج
          </div>
        </div>
      </div>

      {/* 3. FILTERS */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="w-full sm:w-80 relative">
          <Search className="w-4 h-4 text-text-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="بحث برقم الفاتورة أو العميل..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-50 border border-border rounded-xl pr-10 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={cashierFilter}
            onChange={(e) => setCashierFilter(e.target.value)}
            className="bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none"
          >
            <option value="all">كل الكاشيرية بالوردية</option>
            <option value="محمد أحمد">محمد أحمد</option>
            <option value="سارة محمود">سارة محمود</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none"
          >
            <option value="all">كل طرق الدفع</option>
            <option value="نقدي">نقدي (Cash)</option>
            <option value="فيزا">فيزا</option>
            <option value="آجل">آجل</option>
          </select>
        </div>
      </div>

      {/* 4. SHIFT INVOICES TABLE */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم الفاتورة</th>
                <th className="py-3.5 px-4">الوقت</th>
                <th className="py-3.5 px-4">الكاشير</th>
                <th className="py-3.5 px-4">العميل</th>
                <th className="py-3.5 px-4">الأصناف</th>
                <th className="py-3.5 px-4">طريقة الدفع</th>
                <th className="py-3.5 px-4">الإجمالي</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-primary">{inv.id}</td>
                  <td className="py-3 px-4 font-mono text-text-muted">{inv.time}</td>
                  <td className="py-3 px-4 font-bold text-foreground">{inv.cashier}</td>
                  <td className="py-3 px-4">{inv.customer}</td>
                  <td className="py-3 px-4">{inv.items} أصناف</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[11px] font-bold">
                      {inv.payment}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-black text-sm">
                    <span className={inv.total < 0 ? "text-red-600" : "text-foreground"}>
                      {inv.total.toFixed(2)} ج.م
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        title="إعادة طباعة (نسخة مكررة)"
                        onClick={() => alert(`جاري طباعة الفاتورة ${inv.id} كنسخة مكررة...`)}
                        className="p-1.5 text-text-muted hover:text-emerald-600 hover:bg-emerald-50 rounded-lg"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <Link
                        href={`/admin/sales/returns/new?invoice_id=${inv.id}`}
                        title="إرجاع صنف من الفاتورة"
                        className="p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
