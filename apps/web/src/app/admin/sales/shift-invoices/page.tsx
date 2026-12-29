"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { printPdfDocument, printReportPdf } from "@/lib/pdf-print";
import {
  Clock,
  Search,
  Printer,
  RotateCcw,
  ArrowRight,
  Coins,
  CreditCard,
  Wallet,
  Loader2,
  RefreshCw,
  AlertCircle,
  X,
} from "lucide-react";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي",
  card: "فيزا / بطاقة",
  visa: "فيزا",
  mastercard: "ماستركارد",
  credit: "آجل",
  mixed: "مختلط",
  split: "دفع مقسم",
  vodafone_cash: "فودافون كاش",
  instapay: "تحويل فوري",
  wallet: "محفظة إلكترونية",
  bank_transfer: "تحويل بنكي",
};

const STATUS_META: Record<string, { label: string; className: string }> = {
  completed: {
    label: "مكتملة",
    className: "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0A3A2C] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#0F4C3A]",
  },
  partially_returned: {
    label: "مرتجع جزئي",
    className: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900",
  },
  fully_returned: {
    label: "مرتجع كامل",
    className: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-900",
  },
  voided: {
    label: "ملغاة",
    className: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900",
  },
};

function getLocalTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatLocalDateTime(iso: string): { date: string; time: string } {
  if (!iso) return { date: "", time: "—" };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return {
      date: iso.slice(0, 10),
      time: iso.includes("T") ? iso.slice(11, 19) : iso.slice(11, 19) || "—",
    };
  }
  const date = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  const time = `${String(parsed.getHours()).padStart(2, "0")}:${String(parsed.getMinutes()).padStart(2, "0")}:${String(parsed.getSeconds()).padStart(2, "0")}`;
  return { date, time };
}

type ShiftSummary = {
  invoices_count: number;
  total_sales: number;
  total_cash: number;
  total_card: number;
  total_wallet: number;
  total_split: number;
  total_credit: number;
  total_refunds: number;
  current_drawer_cash: number;
};

type ShiftRow = {
  id: number;
  tenant_shift_number?: number;
  shift_number: string;
  cashier_name: string;
  opened_at: string;
  opening_balance: number;
  status: string;
};

type ShiftInvoiceRow = {
  rawId: number;
  id: string;
  time: string;
  date: string;
  cashier: string;
  customer: string;
  items: number;
  paymentKey: string;
  payment: string;
  total: number;
  status: string;
};

function mapInvoiceRow(row: Record<string, unknown>): ShiftInvoiceRow {
  const { date, time } = formatLocalDateTime(String(row.created_at ?? ""));
  const rawPayment = String(row.payment_method ?? "cash");
  const itemsRaw = Array.isArray(row.items) ? row.items : [];

  return {
    rawId: Number(row.id ?? 0),
    id: String(row.invoice_no ?? row.id ?? ""),
    time,
    date,
    cashier: String((row.cashier as Record<string, unknown> | undefined)?.name ?? row.cashier_name ?? "—"),
    customer: String(row.client_name ?? "عميل نقدي"),
    items: itemsRaw.length,
    paymentKey: rawPayment,
    payment: PAYMENT_METHOD_LABELS[rawPayment] ?? rawPayment,
    total: Number(row.total_net ?? 0),
    status: String(row.status ?? "completed"),
  };
}

const EMPTY_SUMMARY: ShiftSummary = {
  invoices_count: 0,
  total_sales: 0,
  total_cash: 0,
  total_card: 0,
  total_wallet: 0,
  total_split: 0,
  total_credit: 0,
  total_refunds: 0,
  current_drawer_cash: 0,
};

export default function ShiftSalesInvoicesViewerPage() {
  const router = useRouter();
  const { currencyCode } = useStoreCurrency();
  const money = (amount: number) => formatCurrency(amount, currencyCode);

  const [isCashier, setIsCashier] = useState(false);
  const [cashierFilter, setCashierFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [shift, setShift] = useState<ShiftRow | null>(null);
  const [summary, setSummary] = useState<ShiftSummary>(EMPTY_SUMMARY);
  const [invoices, setInvoices] = useState<ShiftInvoiceRow[]>([]);
  const [loadingShift, setLoadingShift] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [printingXReport, setPrintingXReport] = useState(false);

  useEffect(() => {
    const user = getStoredUser<{ role?: string; user_role?: string }>();
    const role = String(user?.role ?? user?.user_role ?? "").toLowerCase();
    setIsCashier(role === "cashier");
  }, []);

  const loadData = useCallback(async () => {
    setLoadingShift(true);
    setLoadingInvoices(true);
    setLoadError(null);

    let shiftId: number | null = null;
    let shiftRow: ShiftRow | null = null;
    let shiftSummary = EMPTY_SUMMARY;

    try {
      const shiftRes = await fetch(`${API_BASE}/sales/shifts/current?passive=true`, {
        headers: getAuthHeaders(),
      });
      const shiftJson = await shiftRes.json().catch(() => ({}));
      if (shiftRes.ok && shiftJson.status === "success" && shiftJson.data) {
        const payload = shiftJson.data.shift ?? shiftJson.data;
        if (payload?.id) {
          shiftRow = {
            ...(payload as ShiftRow),
            tenant_shift_number:
              shiftJson.data.tenant_shift_number ?? payload.tenant_shift_number ?? payload.id,
          };
          shiftId = shiftRow.id;
        }
        if (shiftJson.data.summary) {
          const s = shiftJson.data.summary as Record<string, unknown>;
          shiftSummary = {
            invoices_count: Number(s.invoices_count ?? 0),
            total_sales: Number(s.total_sales ?? 0),
            total_cash: Number(s.total_cash ?? 0),
            total_card: Number(s.total_card ?? 0),
            total_wallet: Number(s.total_wallet ?? 0),
            total_split: Number(s.total_split ?? 0),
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
      const invJson = await invRes.json().catch(() => ({}));
      let rows: ShiftInvoiceRow[] = [];

      if (invRes.ok && invJson.status === "success") {
        const raw = (invJson.data?.data ?? invJson.data ?? []) as Record<string, unknown>[];
        rows = raw.map(mapInvoiceRow);

        if (shiftId == null) {
          const today = getLocalTodayIso();
          rows = rows.filter((inv) => inv.date === today);
        }
      } else if (!invRes.ok) {
        setLoadError((prev) => prev ?? (invJson?.message || "تعذر تحميل فواتير الوردية."));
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
      paymentFilter === "all" ||
      (paymentFilter === "card"
        ? ["card", "visa", "mastercard"].includes(inv.paymentKey)
        : paymentFilter === "wallet"
        ? ["wallet", "vodafone_cash", "instapay"].includes(inv.paymentKey)
        : paymentFilter === "mixed"
        ? ["mixed", "split"].includes(inv.paymentKey)
        : inv.paymentKey === paymentFilter);
    const q = search.trim().toLowerCase();
    const matchesSearch =
      q === "" ||
      inv.id.toLowerCase().includes(q) ||
      inv.customer.toLowerCase().includes(q);
    return matchesCashier && matchesPayment && matchesSearch;
  });

  const shiftLabel = shift ? `#${shift.tenant_shift_number ?? shift.id}` : "بدون وردية نشطة";
  const isActiveShift = shift?.status === "active";
  const openingBalance = Number(shift?.opening_balance ?? 0);

  const handlePrintXReport = async () => {
    setPrintingXReport(true);
    setActionError(null);
    try {
      await printReportPdf({
        document_type: "z_report",
        title: `تقرير X-Report للوردية ${shiftLabel}`,
        shift_number: shift?.shift_number ?? undefined,
        kpis: [
          { label: "عدد الفواتير", value: formatArNumber(summary.invoices_count) },
          { label: "إجمالي المبيعات", value: money(summary.total_sales) },
          { label: "النقدي بالدرج", value: money(summary.current_drawer_cash) },
          { label: "الفيزا والشبكة", value: money(summary.total_card) },
          { label: "المرتجعات", value: money(summary.total_refunds) },
        ],
        columns: [
          { key: "invoice_no", label: "رقم الفاتورة", align: "right" },
          { key: "time", label: "الوقت", align: "center" },
          { key: "customer", label: "العميل", align: "right" },
          { key: "payment", label: "الدفع", align: "center" },
          { key: "status", label: "الحالة", align: "center" },
          { key: "total", label: "الإجمالي", align: "left" },
        ],
        rows: filtered.map((inv) => ({
          invoice_no: inv.id,
          time: inv.time,
          customer: inv.customer,
          payment: inv.payment,
          status: STATUS_META[inv.status]?.label ?? inv.status,
          total: money(inv.total),
        })),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "تعذرت طباعة تقرير X-Report.");
    } finally {
      setPrintingXReport(false);
    }
  };

  if (loadingShift || loadingInvoices) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3" dir="rtl">
        <Loader2 className="w-8 h-8 text-[#0F4C3A] dark:text-[#4ADE80] animate-spin" />
        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">جاري تحميل فواتير الوردية...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {(loadError || actionError) && (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError || loadError}</span>
          </div>
          <div className="flex items-center gap-2">
            {loadError && (
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-9 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                إعادة المحاولة
              </button>
            )}
            {actionError && (
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="إغلاق التنبيه"
                className="min-w-8 min-h-8 flex items-center justify-center rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. TOP HEADER & SHIFT BADGE */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/sales"
            aria-label="العودة لسجل المبيعات"
            className="min-w-10 min-h-10 flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-colors shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">
                فواتير مبيعات الوردية ({shiftLabel})
              </h1>
              {isActiveShift ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0A3A2C] dark:text-[#86EFAC] border border-[#BBF7D0] dark:border-[#0F4C3A]">
                  وردية نشطة
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  لا توجد وردية مفتوحة — فواتير اليوم
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {shift
                ? `الكاشير: ${shift.cashier_name} · فُتحت ${formatArDate(shift.opened_at, true)}`
                : "متابعة فواتير اليوم ومطابقة تقرير الإغلاق"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          <button
            type="button"
            onClick={loadData}
            aria-label="تحديث البيانات"
            className="min-w-11 min-h-11 flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={printingXReport}
            onClick={() => void handlePrintXReport()}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 min-h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{printingXReport ? "جاري التجهيز..." : "تقرير X-Report (PDF)"}</span>
          </button>
          {!isCashier && (
            <button
              type="button"
              onClick={() => router.push("/admin/treasury/shift-closing")}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 min-h-11 rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>إغلاق الوردية (Z-Report)</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SHIFT FINANCIAL TILES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>نقدية الدرج الفعلية</span>
            <Wallet className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
          </div>
          <div className="text-lg sm:text-xl font-black text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">
            {money(summary.current_drawer_cash)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono leading-relaxed">
            افتتاحي ({money(openingBalance)}) + كاش ({money(summary.total_cash)}) - مرتجع ({money(summary.total_refunds)})
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>إجمالي المبيعات بالوردية</span>
            <Coins className="w-4 h-4 text-[#16A34A] dark:text-[#4ADE80]" />
          </div>
          <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {money(summary.total_sales)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {formatArNumber(summary.invoices_count)} فاتورة منفذة
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>البطاقات والمحافظ</span>
            <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-lg sm:text-xl font-black text-blue-700 dark:text-blue-300 font-mono tabular-nums">
            {money(summary.total_card + summary.total_wallet)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
            بطاقة: {money(summary.total_card)} · محافظ: {money(summary.total_wallet)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>المرتجعات النقدية</span>
            <RotateCcw className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
            {summary.total_refunds > 0 ? `-${money(summary.total_refunds)}` : money(0)}
          </div>
          <div className="text-[11px] text-rose-700 dark:text-rose-300 mt-1">مخصومة من نقدية الدرج</div>
        </div>
      </div>

      {/* 3. FILTERS */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="w-full sm:w-80 relative">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="بحث برقم الفاتورة أو العميل..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-10 pe-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="تصفية حسب الكاشير"
            value={cashierFilter}
            onChange={(e) => setCashierFilter(e.target.value)}
            className="min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
          >
            <option value="all">كل الكاشيرية</option>
            {cashierOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية حسب طريقة الدفع"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F4C3A]"
          >
            <option value="all">كل طرق الدفع</option>
            <option value="cash">نقدي</option>
            <option value="card">فيزا / بطاقة</option>
            <option value="credit">آجل</option>
            <option value="mixed">مختلط / مقسم</option>
            <option value="wallet">محفظة / تحويل فوري</option>
          </select>
        </div>
      </div>

      {/* 4. SHIFT INVOICES TABLE */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-black text-slate-900 dark:text-slate-100">لا توجد فواتير مطابقة</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ستظهر هنا فواتير نقطة البيع فور تنفيذ عمليات البيع على الوردية الحالية.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs min-w-[700px]">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3.5 px-4 text-start">رقم الفاتورة</th>
                  <th className="py-3.5 px-4 text-start">الوقت</th>
                  <th className="py-3.5 px-4 text-start">الكاشير</th>
                  <th className="py-3.5 px-4 text-start">العميل</th>
                  <th className="py-3.5 px-4 text-start">الأصناف</th>
                  <th className="py-3.5 px-4 text-start">طريقة الدفع</th>
                  <th className="py-3.5 px-4 text-start">الحالة</th>
                  <th className="py-3.5 px-4 text-start">الإجمالي</th>
                  <th className="py-3.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-medium">
                {filtered.map((inv) => {
                  const statusMeta = STATUS_META[inv.status] ?? {
                    label: inv.status,
                    className: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
                  };
                  return (
                    <tr key={inv.rawId || inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                        <span dir="ltr">{inv.id}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                        <span dir="ltr">{inv.time}</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">{inv.cashier}</td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{inv.customer}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{formatArNumber(inv.items)} أصناف</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 rounded text-[11px] font-bold">
                          {inv.payment}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-black text-sm font-mono tabular-nums">
                        <span className={inv.total < 0 || inv.status === "voided" ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-slate-100"}>
                          {money(inv.total)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            aria-label={`طباعة الفاتورة ${inv.id}`}
                            title="طباعة PDF"
                            onClick={() => {
                              if (inv.rawId > 0) {
                                setActionError(null);
                                void printPdfDocument("pos_receipt", inv.rawId).catch((err) => {
                                  setActionError(err instanceof Error ? err.message : "تعذرت طباعة الفاتورة.");
                                });
                              }
                            }}
                            className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 rounded-lg cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {inv.status !== "voided" && inv.status !== "fully_returned" && (
                            <Link
                              href={`/admin/sales/returns/new?invoice_id=${encodeURIComponent(inv.id)}`}
                              aria-label={`إرجاع من الفاتورة ${inv.id}`}
                              title="إرجاع صنف من الفاتورة"
                              className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}