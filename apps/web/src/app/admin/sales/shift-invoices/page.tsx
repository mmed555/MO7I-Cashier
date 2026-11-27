"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatMoney } from "@/lib/store-currency";
import {
  Clock,
  Search,
  Printer,
  RotateCcw,
  ArrowRight,
  DollarSign,
  CreditCard,
  Wallet,
  Loader2,
} from "lucide-react";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي",
  card: "فيزا",
  credit: "آجل",
  mixed: "مختلط",
  vodafone_cash: "فودافون كاش",
  instapay: "إنستا باي",
  wallet: "فودافون كاش",
};

type ShiftSummary = {
  invoices_count: number;
  total_sales: number;
  total_cash: number;
  total_card: number;
  total_credit: number;
  total_refunds: number;
  current_drawer_cash: number;
};

type ShiftRow = {
  id: number;
  shift_number: string;
  cashier_name: string;
  opened_at: string;
  opening_balance: number;
  status: string;
};

type ShiftInvoiceRow = {
  id: string;
  time: string;
  date: string;
  cashier: string;
  customer: string;
  items: number;
  payment: string;
  total: number;
  status: string;
};

function mapInvoiceRow(row: Record<string, unknown>): ShiftInvoiceRow {
  const created = String(row.created_at ?? "");
  const date = created.slice(0, 10);
  const time = created.includes("T") ? created.slice(11, 19) : created.slice(11, 19) || "—";
  const rawPayment = String(row.payment_method ?? "cash");
  const itemsRaw = Array.isArray(row.items) ? row.items : [];

  return {
    id: String(row.invoice_no ?? row.id ?? ""),
    time,
    date,
    cashier: String(row.cashier_name ?? "—"),
    customer: String(row.client_name ?? "عميل نقدي"),
    items: itemsRaw.length,
    payment: PAYMENT_METHOD_LABELS[rawPayment] ?? rawPayment,
    total: Number(row.total_net ?? 0),
    status: String(row.status ?? "completed"),
  };
}

function formatOpenedAt(openedAt: string | undefined): string {
  if (!openedAt) return "—";
  try {
    const d = new Date(openedAt);
    if (Number.isNaN(d.getTime())) return openedAt;
    return d.toLocaleString("ar-EG", {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      day: "numeric",
      month: "long",
    });
  } catch {
    return openedAt;
  }
}

const EMPTY_SUMMARY: ShiftSummary = {
  invoices_count: 0,
  total_sales: 0,
  total_cash: 0,
  total_card: 0,
  total_credit: 0,
  total_refunds: 0,
  current_drawer_cash: 0,
};

export default function ShiftSalesInvoicesViewerPage() {
  const { symbol: currencySymbol, currencyCode } = useStoreCurrency();
  const money = (amount: number) => formatMoney(amount, currencyCode);

  const [cashierFilter, setCashierFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [shift, setShift] = useState<ShiftRow | null>(null);
  const [summary, setSummary] = useState<ShiftSummary>(EMPTY_SUMMARY);
  const [invoices, setInvoices] = useState<ShiftInvoiceRow[]>([]);
  const [loadingShift, setLoadingShift] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoadingShift(true);
    setLoadingInvoices(true);
    setLoadError(null);

    let shiftId: number | null = null;
    let shiftRow: ShiftRow | null = null;
    let shiftSummary = EMPTY_SUMMARY;

    try {
      const shiftRes = await fetch(`${API_BASE}/sales/shifts/current`, {
        headers: getAuthHeaders(),
      });
      const shiftJson = await shiftRes.json();
      if (shiftJson.status === "success" && shiftJson.data) {
        const payload = shiftJson.data.shift ?? shiftJson.data;
        if (payload?.id) {
          shiftRow = payload as ShiftRow;
          shiftId = shiftRow.id;
        }
        if (shiftJson.data.summary) {
          const s = shiftJson.data.summary as Record<string, unknown>;
          shiftSummary = {
            invoices_count: Number(s.invoices_count ?? 0),
            total_sales: Number(s.total_sales ?? 0),
            total_cash: Number(s.total_cash ?? 0),
            total_card: Number(s.total_card ?? 0),
            total_credit: Number(s.total_credit ?? 0),
            total_refunds: Number(s.total_refunds ?? 0),
            current_drawer_cash: Number(s.current_drawer_cash ?? 0),
          };
        }
      }
      setShift(shiftRow);
      setSummary(shiftSummary);
    } catch {
      setLoadError("تعذر تحميل بيانات الوردية. تحقق من الاتصال وحاول مرة أخرى.");
      setShift(null);
      setSummary(EMPTY_SUMMARY);
    } finally {
      setLoadingShift(false);
    }

    try {
      let url = `${API_BASE}/sales/invoices?per_page=200`;
      if (shiftId != null) {
        url += `&shift_id=${shiftId}`;
      }

      const invRes = await fetch(url, { headers: getAuthHeaders() });
      const invJson = await invRes.json();
      let rows: ShiftInvoiceRow[] = [];

      if (invJson.status === "success") {
        const raw = (invJson.data?.data ?? invJson.data ?? []) as Record<string, unknown>[];
        rows = raw.map(mapInvoiceRow);

        if (shiftId == null) {
          const today = new Date().toISOString().slice(0, 10);
          rows = rows.filter((inv) => inv.date === today);
        }
      }

      setInvoices(rows);
    } catch {
      setLoadError((prev) => prev ?? "تعذر تحميل فواتير الوردية.");
      setInvoices([]);
    } finally {
      setLoadingInvoices(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cashierOptions = useMemo(() => {
    const names = new Set(invoices.map((inv) => inv.cashier).filter((n) => n && n !== "—"));
    return Array.from(names);
  }, [invoices]);

  const filtered = invoices.filter((inv) => {
    const matchesCashier = cashierFilter === "all" || inv.cashier === cashierFilter;
    const matchesPayment =
      paymentFilter === "all" || inv.payment.includes(paymentFilter);
    const matchesSearch =
      search === "" ||
      inv.id.toLowerCase().includes(search.toLowerCase()) ||
      inv.customer.includes(search);
    return matchesCashier && matchesPayment && matchesSearch;
  });

  const shiftLabel = shift?.shift_number ?? "بدون وردية نشطة";
  const isActiveShift = shift?.status === "active";
  const openingBalance = Number(shift?.opening_balance ?? 0);

  if (loadingShift && loadingInvoices) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3" dir="rtl">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <p className="text-sm font-bold text-text-muted">جاري تحميل فواتير الوردية...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold px-4 py-3 rounded-xl">
          {loadError}
        </div>
      )}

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
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-foreground">
                فواتير مبيعات الوردية ({shiftLabel})
              </h2>
              {isActiveShift ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0] animate-pulse">
                  وردية نشطة 🟢
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                  لا توجد وردية مفتوحة — عرض فواتير اليوم
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {shift
                ? `الكاشير: ${shift.cashier_name} · فُتحت ${formatOpenedAt(shift.opened_at)}`
                : "متابعة فواتير اليوم ومطابقة تقرير الإغلاق Z-Report"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => alert("جاري طباعة تقرير الوردية المصغر X-Report...")}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-foreground rounded-xl text-xs font-bold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة تقرير X-Report</span>
          </button>
          <button
            type="button"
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
            <Wallet className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-[#0A3A2C]">{money(summary.current_drawer_cash)}</div>
          <div className="text-[10px] text-text-muted mt-1">
            افتتاحي ({openingBalance.toFixed(2)} {currencySymbol}) + كاش (
            {summary.total_cash.toFixed(2)}) - مرتجع ({summary.total_refunds.toFixed(2)})
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>إجمالي المبيعات بالوردية</span>
            <DollarSign className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-foreground">{money(summary.total_sales)}</div>
          <div className="text-[10px] text-text-muted mt-1">
            {summary.invoices_count} فاتورة منفذة
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>مدفوعات الفيزا والشبكة</span>
            <CreditCard className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-blue-700">{money(summary.total_card)}</div>
          <div className="text-[10px] text-text-muted mt-1">محصل عبر نقاط البيع الإلكترونية</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>المرتجعات النقدية</span>
            <RotateCcw className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-xl font-black text-red-600">-{money(summary.total_refunds)}</div>
          <div className="text-[10px] text-red-700 mt-1">مخصومة من نقدية الدرج</div>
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
            {cashierOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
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
        {loadingInvoices ? (
          <div className="py-16 flex flex-col items-center gap-2 text-text-muted">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="text-xs font-bold">جاري تحميل الفواتير...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-black text-foreground">لا توجد فواتير في هذه الوردية</p>
            <p className="text-xs text-text-muted">
              ستظهر هنا فواتير نقطة البيع فور تنفيذ عمليات البيع على الوردية الحالية.
            </p>
          </div>
        ) : (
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
                        {money(inv.total)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          title="إعادة طباعة (نسخة مكررة)"
                          onClick={() => alert(`جاري طباعة الفاتورة ${inv.id} كنسخة مكررة...`)}
                          className="p-1.5 text-text-muted hover:text-primary hover:bg-[#ECFDF5] rounded-lg"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <Link
                          href={`/admin/sales/returns/new?invoice_id=${encodeURIComponent(inv.id)}`}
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
        )}
      </div>
    </div>
  );
}