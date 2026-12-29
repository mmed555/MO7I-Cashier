"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArNumber } from "@/lib/store-currency";
import Link from "next/link";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import { printReportPdf } from "@/lib/pdf-print";
import {
  ReceiptText,
  Search,
  Eye,
  Printer,
  RotateCcw,
  XCircle,
  Clock,
  Plus,
  ShoppingCart,
  Layers,
  Coins,
  CreditCard,
  FileSpreadsheet,
  X,
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";

interface SalesInvoiceRecord {
  rawId: number;
  id: string;
  time: string;
  date: string;
  cashier: string;
  customer: string;
  customerPhone?: string;
  branch: string;
  warehouse: string;
  type: "pos_quick" | "standard" | "delivery" | "takeaway" | "wholesale" | "quotation";
  typeName: string;
  subtotal: number;
  discount: number;
  tax: number;
  deliveryFee: number;
  total: number;
  paid: number;
  remaining: number;
  paymentMethodKey: string;
  paymentMethod: string;
  status: "completed" | "partially_returned" | "fully_returned" | "voided";
  itemsCount: number;
  items: {
    name: string;
    unit: string;
    qty: number;
    price: number;
    total: number;
  }[];
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي",
  card: "فيزا / بطاقة",
  visa: "فيزا",
  mastercard: "ماستركارد",
  credit: "آجل",
  mixed: "مختلط",
  split: "دفع مقسم",
  vodafone_cash: "فودافون كاش",
  instapay: "تحويل فوري (InstaPay)",
  wallet: "محفظة إلكترونية",
  bank_transfer: "تحويل بنكي",
};

const INVOICE_TYPE_LABELS: Record<string, { type: SalesInvoiceRecord["type"]; typeName: string }> = {
  pos_quick: { type: "pos_quick", typeName: "كاشير سريع" },
  standard: { type: "standard", typeName: "فاتورة مبيعات" },
  wholesale: { type: "wholesale", typeName: "فاتورة جملة" },
  delivery: { type: "delivery", typeName: "توصيل منازل" },
  takeaway: { type: "takeaway", typeName: "تيك أواي" },
  quotation: { type: "quotation", typeName: "عرض سعر" },
};

const STATUS_LABELS: Record<string, string> = {
  completed: "مكتملة",
  partially_returned: "مرتجع جزئي",
  fully_returned: "مرتجع كامل",
  voided: "ملغاة",
};

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatLocalDateTime(iso: string): { date: string; time: string } {
  if (!iso) return { date: "—", time: "—" };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    const date = iso.slice(0, 10) || "—";
    const time = iso.includes("T") ? iso.slice(11, 19) : iso.slice(11, 19) || "—";
    return { date, time };
  }
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getDate()).padStart(2, "0");
  const hh = String(parsed.getHours()).padStart(2, "0");
  const mi = String(parsed.getMinutes()).padStart(2, "0");
  const ss = String(parsed.getSeconds()).padStart(2, "0");
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}:${ss}` };
}

function getLocalTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function mapSalesInvoice(row: Record<string, unknown>): SalesInvoiceRecord {
  const { date, time } = formatLocalDateTime(String(row.created_at ?? ""));
  const rawPayment = String(row.payment_method ?? "cash");
  const invoiceType = String(row.invoice_type ?? "pos_quick");
  const typeInfo = INVOICE_TYPE_LABELS[invoiceType] ?? {
    type: "pos_quick" as const,
    typeName: invoiceType,
  };
  const itemsRaw = Array.isArray(row.items) ? row.items : [];
  const items = itemsRaw.map((item) => {
    const it = item as Record<string, unknown>;
    return {
      name: String(it.product_name ?? ""),
      unit: String(it.unit_name ?? "قطعة"),
      qty: Number(it.quantity ?? 0),
      price: Number(it.unit_price ?? 0),
      total: Number(it.total_price ?? 0),
    };
  });

  return {
    rawId: Number(row.id ?? 0),
    id: String(row.invoice_no ?? row.id ?? ""),
    time,
    date,
    cashier: String((row.cashier as Record<string, unknown> | undefined)?.name ?? row.cashier_name ?? "—"),
    customer: String(row.client_name ?? "عميل نقدي"),
    customerPhone: row.client_phone ? String(row.client_phone) : undefined,
    branch: String(row.branch_name ?? "—"),
    warehouse: String(row.warehouse_name ?? "—"),
    type: typeInfo.type,
    typeName: typeInfo.typeName,
    subtotal: Number(row.subtotal ?? 0),
    discount: Number(row.discount_amount ?? 0),
    tax: Number(row.tax_amount ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total_net ?? 0),
    paid: Number(row.paid_amount ?? 0),
    remaining: Number(row.remaining_amount ?? 0),
    paymentMethodKey: rawPayment,
    paymentMethod: PAYMENT_METHOD_LABELS[rawPayment] ?? rawPayment,
    status: (row.status as SalesInvoiceRecord["status"]) ?? "completed",
    itemsCount: items.length,
    items,
  };
}

export default function SalesDirectoryPage() {
  const { currencyCode } = useStoreCurrency();
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [invoices, setInvoices] = useState<SalesInvoiceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoiceRecord | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);
  const [printingReport, setPrintingReport] = useState(false);

  const [voidTarget, setVoidTarget] = useState<SalesInvoiceRecord | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pdfOpen) setPdfOpen(false);
        else if (viewModalOpen && !voidTarget) setViewModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pdfOpen, viewModalOpen, voidTarget]);

  const fetchInvoices = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "25",
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (typeFilter !== "all") params.set("invoice_type", typeFilter);
      if (paymentFilter !== "all") params.set("payment_method", paymentFilter);

      const res = await fetch(`${API_BASE}/sales/invoices?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        const pager = data.data;
        const rows = (Array.isArray(pager?.data) ? pager.data : Array.isArray(pager) ? pager : []) as Record<string, unknown>[];
        setInvoices(rows.map(mapSalesInvoice));
        setLastPage(Math.max(1, Number(pager?.last_page ?? 1)));
        setTotalCount(Number(pager?.total ?? rows.length));
      } else {
        setInvoices([]);
        setLastPage(1);
        setTotalCount(0);
        setFetchError(data?.message || "تعذر تحميل سجل فواتير المبيعات.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setInvoices([]);
      setFetchError("تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.");
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [page, debouncedSearch, statusFilter, typeFilter, paymentFilter]);

  useEffect(() => {
    fetchInvoices();
    return () => abortRef.current?.abort();
  }, [fetchInvoices]);

  const totalSalesRevenue = invoices
    .filter((i) => i.status !== "voided")
    .reduce((sum, i) => sum + i.total, 0);
  const totalCashInDrawer = invoices
    .filter((i) => i.status !== "voided" && i.paymentMethodKey === "cash")
    .reduce((sum, i) => sum + i.paid, 0);
  const totalCardSales = invoices
    .filter((i) => i.status !== "voided" && ["card", "visa", "mastercard"].includes(i.paymentMethodKey))
    .reduce((sum, i) => sum + i.paid, 0);
  const totalCreditSales = invoices
    .filter((i) => i.status !== "voided" && i.remaining > 0)
    .reduce((sum, i) => sum + i.remaining, 0);

  const handleAuthorizedVoid = async (overrideData: { override_token?: string; override?: { reason?: string | null } }) => {
    if (!voidTarget) return;
    try {
      const res = await fetch(`${API_BASE}/sales/invoices/${voidTarget.rawId}/void`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          override_token: overrideData.override_token,
          reason: overrideData.override?.reason || "بناءً على طلب المدير",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        setStatusBanner({
          type: "success",
          text: `تم إلغاء الفاتورة ${voidTarget.id} وتصفير أثرها المالي والمخزني بنجاح`,
        });
        setVoidTarget(null);
        setViewModalOpen(false);
        fetchInvoices();
      } else {
        setStatusBanner({
          type: "error",
          text: data?.message || "تعذر إلغاء الفاتورة",
        });
      }
    } catch {
      setStatusBanner({
        type: "error",
        text: "تعذر الاتصال بالخادم لإلغاء الفاتورة",
      });
    }
  };

  const handleExportCsv = () => {
    const header = ["رقم الفاتورة", "التاريخ", "الوقت", "العميل", "النوع", "طريقة الدفع", "الإجمالي", "المدفوع", "المتبقي", "الحالة"];
    const lines = invoices.map((inv) =>
      [
        inv.id,
        inv.date,
        inv.time,
        inv.customer,
        inv.typeName,
        inv.paymentMethod,
        inv.total.toFixed(2),
        inv.paid.toFixed(2),
        inv.remaining.toFixed(2),
        STATUS_LABELS[inv.status] ?? inv.status,
      ]
        .map(sanitizeCsvCell)
        .join(",")
    );
    const csv = "\uFEFF" + [header.map(sanitizeCsvCell).join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales-invoices-${getLocalTodayIso()}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePrintListPdf = async () => {
    if (invoices.length === 0) {
      setStatusBanner({ type: "error", text: "لا توجد فواتير لطباعتها في الصفحة الحالية." });
      return;
    }
    setPrintingReport(true);
    setStatusBanner(null);
    try {
      await printReportPdf({
        document_type: "financial_report",
        title: "قائمة فواتير المبيعات",
        subtitle: `صفحة ${page} من ${lastPage} — إجمالي المطابق: ${totalCount}`,
        kpis: [
          { label: "إجمالي الصفحة", value: money(totalSalesRevenue) },
          { label: "النقدي", value: money(totalCashInDrawer) },
          { label: "البطاقات", value: money(totalCardSales) },
          { label: "الآجل المتبقي", value: money(totalCreditSales) },
        ],
        columns: [
          { key: "invoice_no", label: "رقم الفاتورة", align: "right" },
          { key: "date", label: "التاريخ", align: "center" },
          { key: "customer", label: "العميل", align: "right" },
          { key: "payment", label: "طريقة الدفع", align: "center" },
          { key: "total", label: "الإجمالي", align: "left" },
          { key: "status", label: "الحالة", align: "center" },
        ],
        rows: invoices.map((inv) => ({
          invoice_no: inv.id,
          date: inv.date,
          customer: inv.customer,
          payment: inv.paymentMethod,
          total: money(inv.total),
          status: STATUS_LABELS[inv.status] ?? inv.status,
        })),
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: err instanceof Error ? err.message : "تعذرت طباعة التقرير",
      });
    } finally {
      setPrintingReport(false);
    }
  };

  const canVoid = (status: SalesInvoiceRecord["status"]) =>
    status === "completed";

  return (
    <div className="space-y-6 pb-8">
      {statusBanner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            statusBanner.type === "success"
              ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border-[#BBF7D0] dark:border-[#0F4C3A] text-[#0A3A2C] dark:text-[#86EFAC]"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300"
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="إغلاق التنبيه"
            className="min-h-8 min-w-8 flex items-center justify-center rounded-lg text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {fetchError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchInvoices}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* 1. TOP HEADER & QUICK ACTIONS */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] rounded-xl">
              <ReceiptText className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">
              سجل فواتير المبيعات ونقاط البيع
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            متابعة كافة فواتير البيع المباشر، التوصيل، الآجل، فواتير الورديات، وإعادة الطباعة
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap w-full lg:w-auto">
          <Link
            href="/admin/pos"
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#0F4C3A] text-white px-5 min-h-11 rounded-lg text-xs font-black shadow-sm hover:bg-[#0A3A2C] transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>شاشة الكاشير السريع</span>
          </Link>

          <Link
            href="/admin/sales/invoices/new"
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 px-4 min-h-11 rounded-lg text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Plus className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
            <span>فاتورة مبيعات جديدة</span>
          </Link>
        </div>
      </div>

      {/* 2. SUB-PAGES NAVIGATION CARDS */}
      <div data-tour="sales-quick-nav" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          href="/admin/sales/shift-invoices"
          className="flex items-center gap-3 p-3.5 min-h-[60px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs hover:border-[#0F4C3A] dark:hover:border-[#22C55E] transition-colors group"
        >
          <div className="p-2.5 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded-lg group-hover:bg-[#0F4C3A] group-hover:text-white transition-colors shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-start min-w-0">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">فواتير الوردية الحالية</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">متابعة نقدية الدرج وتقرير الإغلاق</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/held-invoices"
          className="flex items-center gap-3 p-3.5 min-h-[60px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs hover:border-[#0F4C3A] dark:hover:border-[#22C55E] transition-colors group"
        >
          <div className="p-2.5 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg group-hover:bg-[#0F4C3A] group-hover:text-white transition-colors shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="text-start min-w-0">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">الفواتير المعلقة</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">استرجاع مسودات البيع F9</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/returns"
          className="flex items-center gap-3 p-3.5 min-h-[60px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs hover:border-[#0F4C3A] dark:hover:border-[#22C55E] transition-colors group"
        >
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg group-hover:bg-[#0F4C3A] group-hover:text-white transition-colors shrink-0">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="text-start min-w-0">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">سجل المرتجعات</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">فواتير الاسترجاع والرد</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/price-checker"
          className="flex items-center gap-3 p-3.5 min-h-[60px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs hover:border-[#0F4C3A] dark:hover:border-[#22C55E] transition-colors group"
        >
          <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-[#4ADE80] rounded-lg group-hover:bg-[#0F4C3A] group-hover:text-white transition-colors shrink-0">
            <Eye className="w-5 h-5" />
          </div>
          <div className="text-start min-w-0">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">فاحص الأسعار</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">شاشة استعلام العملاء والكاميرا</p>
          </div>
        </Link>
      </div>

      {/* 3. KPI FINANCIAL SUMMARY (current page scope clearly noted) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>إجمالي الصفحة الحالية</span>
            <ReceiptText className="w-4 h-4 text-[#0F4C3A] dark:text-[#4ADE80]" />
          </div>
          <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">{money(totalSalesRevenue)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {formatArNumber(invoices.length)} من أصل {formatArNumber(totalCount)} فاتورة
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>النقدي بالصفحة</span>
            <Coins className="w-4 h-4 text-[#16A34A] dark:text-[#4ADE80]" />
          </div>
          <div className="text-lg sm:text-xl font-black text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">{money(totalCashInDrawer)}</div>
          <div className="text-[11px] text-[#16A34A] dark:text-[#4ADE80] font-bold mt-1">
            مدفوعات نقدية مكتملة
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>الفيزا والشبكة</span>
            <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-lg sm:text-xl font-black text-blue-700 dark:text-blue-300 font-mono tabular-nums">{money(totalCardSales)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            بطاقات بنكية وماكينات دفع
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1 font-bold">
            <span>المتبقي آجل</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">{money(totalCreditSales)}</div>
          <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">مستحقة في حسابات العملاء</div>
        </div>
      </div>

      {/* 4. FILTERS & SEARCH BAR */}
      <div data-tour="sales-search-bar" className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث برقم الفاتورة، اسم العميل، أو الهاتف..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-10 pe-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] focus:bg-white dark:focus:bg-slate-800 transition-colors text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            aria-label="تصفية حسب طريقة الدفع"
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
          >
            <option value="all">كل طرق الدفع</option>
            <option value="cash">نقدي</option>
            <option value="card">فيزا / بطاقة بنكية</option>
            <option value="credit">آجل</option>
            <option value="mixed">مختلط / مقسم</option>
            <option value="wallet">محفظة إلكترونية / تحويل فوري</option>
            <option value="bank_transfer">تحويل بنكي</option>
          </select>

          <select
            aria-label="تصفية حسب نوع الفاتورة"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
          >
            <option value="all">كل أنواع الفواتير</option>
            <option value="pos_quick">كاشير سريع</option>
            <option value="standard">فاتورة عادية</option>
            <option value="wholesale">فاتورة جملة</option>
            <option value="delivery">توصيل منازل</option>
            <option value="takeaway">تيك أواي</option>
            <option value="quotation">عرض سعر</option>
          </select>

          <select
            aria-label="تصفية حسب حالة الفاتورة"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-[#0F4C3A] dark:focus:border-[#22C55E] text-slate-900 dark:text-slate-100"
          >
            <option value="all">كل الحالات</option>
            <option value="completed">مكتملة</option>
            <option value="partially_returned">مرتجع جزئي</option>
            <option value="fully_returned">مرتجع كامل</option>
            <option value="voided">ملغاة</option>
          </select>
        </div>
      </div>

      {/* 5. INVOICES MASTER TABLE */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-900 dark:text-slate-100">
            فواتير المبيعات المسجلة ({formatArNumber(totalCount)})
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={fetchInvoices}
              aria-label="تحديث القائمة"
              className="flex items-center justify-center gap-1 px-3 min-h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              disabled={printingReport || invoices.length === 0}
              onClick={() => void handlePrintListPdf()}
              className="flex items-center justify-center gap-1.5 px-3 min-h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0F4C3A] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printingReport ? "جاري التجهيز..." : "طباعة PDF"}</span>
            </button>
            <button
              type="button"
              disabled={invoices.length === 0}
              onClick={handleExportCsv}
              className="flex items-center justify-center gap-1.5 px-3 min-h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0F4C3A] disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs min-w-[780px]">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4 text-start">رقم الفاتورة</th>
                <th className="py-3.5 px-4 text-start">التاريخ والوقت</th>
                <th className="py-3.5 px-4 text-start">الكاشير / الفرع</th>
                <th className="py-3.5 px-4 text-start">العميل</th>
                <th className="py-3.5 px-4 text-start">النوع والأصناف</th>
                <th className="py-3.5 px-4 text-start">طريقة الدفع</th>
                <th className="py-3.5 px-4 text-start">الإجمالي الصافي</th>
                <th className="py-3.5 px-4 text-start">الحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400 font-bold">
                    جاري تحميل فواتير المبيعات...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <ReceiptText className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                    <p className="font-bold">لا توجد فواتير مبيعات مطابقة</p>
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.rawId || inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoice(inv);
                          setViewModalOpen(true);
                        }}
                        className="hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span dir="ltr">{inv.id}</span>
                        <ArrowUpRight className="w-3 h-3 text-slate-400" />
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <span dir="ltr" className="font-bold text-slate-900 dark:text-slate-100 block font-mono">{inv.time}</span>
                      <span dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{inv.date}</span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-slate-100 block">{inv.cashier}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{inv.branch}</span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-slate-100 block">{inv.customer}</span>
                      {inv.customerPhone && (
                        <span dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{inv.customerPhone}</span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[11px] font-bold text-slate-800 dark:text-slate-200 block w-fit">
                        {inv.typeName}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        {formatArNumber(inv.itemsCount)} أصناف
                      </span>
                    </td>

                    <td className="py-3 px-4 font-bold">
                      <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-md text-[11px] border border-blue-200 dark:border-blue-900 block w-fit">
                        {inv.paymentMethod}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="text-sm font-black text-slate-900 dark:text-slate-100 block font-mono tabular-nums">
                        {money(inv.total)}
                      </span>
                      {inv.remaining > 0.005 && (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold block font-mono tabular-nums">
                          متبقي آجل: {money(inv.remaining)}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {inv.status === "completed" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0A3A2C] dark:text-[#86EFAC] border border-[#BBF7D0] dark:border-[#0F4C3A]">
                          مكتملة
                        </span>
                      )}
                      {inv.status === "partially_returned" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                          مرتجع جزئي
                        </span>
                      )}
                      {inv.status === "fully_returned" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-900">
                          مرتجع كامل
                        </span>
                      )}
                      {inv.status === "voided" && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                          ملغاة
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          aria-label={`معاينة الفاتورة ${inv.id}`}
                          title="معاينة الفاتورة كاملة"
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setViewModalOpen(true);
                          }}
                          className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          aria-label={`طباعة الفاتورة ${inv.id}`}
                          title="طباعة PDF"
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setPdfOpen(true);
                          }}
                          className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 rounded-lg transition-colors cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        {inv.status !== "voided" && inv.status !== "fully_returned" && (
                          <Link
                            href={`/admin/sales/returns/new?invoice_id=${encodeURIComponent(inv.id)}`}
                            aria-label={`إصدار مرتجع للفاتورة ${inv.id}`}
                            title="إصدار مرتجع لهذه الفاتورة"
                            className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </Link>
                        )}

                        {canVoid(inv.status) && (
                          <button
                            type="button"
                            aria-label={`إلغاء الفاتورة ${inv.id}`}
                            title="إلغاء الفاتورة بالكامل (بصلاحية مدير)"
                            onClick={() => setVoidTarget(inv)}
                            className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {lastPage > 1 && (
          <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-semibold">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)} — إجمالي {formatArNumber(totalCount)} فاتورة
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                السابق
              </button>
              <button
                type="button"
                disabled={page >= lastPage || isLoading}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                className="inline-flex items-center gap-1 px-3 min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                التالي
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* VIEW INVOICE FULL DETAILS */}
      {viewModalOpen && selectedInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`تفاصيل الفاتورة ${selectedInvoice.id}`}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] rounded-xl shrink-0">
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 dark:text-slate-100 truncate">
                    تفاصيل الفاتورة: <span dir="ltr">{selectedInvoice.id}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {selectedInvoice.date} • {selectedInvoice.time} • بواسطة: {selectedInvoice.cashier}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق النافذة"
                onClick={() => setViewModalOpen(false)}
                className="min-w-10 min-h-10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-start text-xs min-w-[440px]">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold">
                  <tr>
                    <th className="py-2.5 px-3 text-start">الصنف</th>
                    <th className="py-2.5 px-3 text-start">الوحدة</th>
                    <th className="py-2.5 px-3 text-start">الكمية</th>
                    <th className="py-2.5 px-3 text-start">السعر</th>
                    <th className="py-2.5 px-3 text-start">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {selectedInvoice.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">{it.name}</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{it.unit}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                        {formatArNumber(it.qty)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{money(it.price)}</td>
                      <td className="py-2.5 px-3 font-mono font-black text-slate-900 dark:text-slate-100 tabular-nums">
                        {money(it.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>المجموع الفرعي:</span>
                <span className="font-mono tabular-nums">{money(selectedInvoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>الخصم المباشر:</span>
                <span className="font-mono text-[#0F4C3A] dark:text-[#4ADE80] tabular-nums">
                  {selectedInvoice.discount > 0 ? `-${money(selectedInvoice.discount)}` : money(0)}
                </span>
              </div>
              {selectedInvoice.deliveryFee > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>رسوم التوصيل:</span>
                  <span className="font-mono tabular-nums">{money(selectedInvoice.deliveryFee)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>الضريبة:</span>
                <span className="font-mono tabular-nums">{money(selectedInvoice.tax)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-slate-900 dark:text-slate-100 pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>صافي الفاتورة النهائي:</span>
                <span className="text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">{money(selectedInvoice.total)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                <span>المدفوع ({selectedInvoice.paymentMethod}):</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">{money(selectedInvoice.paid)}</span>
              </div>
              {selectedInvoice.remaining > 0.005 && (
                <div className="flex justify-between text-xs text-amber-700 dark:text-amber-300 font-bold pt-1">
                  <span>المتبقي آجل:</span>
                  <span className="font-mono tabular-nums">{money(selectedInvoice.remaining)}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              {canVoid(selectedInvoice.status) ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedInvoice;
                    setViewModalOpen(false);
                    setVoidTarget(target);
                  }}
                  className="px-4 min-h-11 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-lg cursor-pointer"
                >
                  إلغاء الفاتورة
                </button>
              ) : selectedInvoice.status === "voided" ? (
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">هذه الفاتورة ملغاة</span>
              ) : (
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">لا يمكن إلغاء فاتورة عليها مرتجع</span>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="flex items-center gap-1.5 px-4 min-h-11 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة / تحميل PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewModalOpen(false)}
                  className="px-4 min-h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold rounded-lg cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SupervisorOverrideModal
        isOpen={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        actionCode="void_invoice_after_save"
        actionName="إلغاء فاتورة مبيعات معتمدة"
        actionDescription={
          voidTarget
            ? `إلغاء الفاتورة ${voidTarget.id} بقيمة ${money(voidTarget.total)} وإرجاع المنتجات للمخزن`
            : undefined
        }
        onSuccess={handleAuthorizedVoid}
      />

      {selectedInvoice && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="sales_invoice"
          documentId={selectedInvoice.rawId}
          title={`فاتورة مبيعات ${selectedInvoice.id}`}
          filename={`invoice-${selectedInvoice.id}.pdf`}
          whatsappLoading={sendingWhatsapp}
          onSendWhatsApp={async () => {
            setSendingWhatsapp(true);
            setStatusBanner(null);
            try {
              const res = await fetch(`${API_BASE}/whatsapp/send-invoice`, {
                method: "POST",
                headers: {
                  ...getAuthHeaders(),
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  invoice_id: selectedInvoice.rawId,
                  phone: selectedInvoice.customerPhone || undefined,
                }),
              });
              const json = await res.json().catch(() => ({}));
              if (res.ok) {
                setStatusBanner({
                  type: "success",
                  text: json?.message || "تم إرسال الفاتورة عبر الواتساب بنجاح.",
                });
              } else {
                setStatusBanner({
                  type: "error",
                  text: json?.message || "تعذر إرسال الفاتورة عبر الواتساب.",
                });
              }
            } catch {
              setStatusBanner({
                type: "error",
                text: "تعذر الاتصال بخدمة الواتساب.",
              });
            } finally {
              setSendingWhatsapp(false);
            }
          }}
        />
      )}
    </div>
  );
}
