"use client";

import { useState, useEffect, useCallback } from "react";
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
  card: "فيزا",
  credit: "آجل",
  mixed: "مختلط",
  vodafone_cash: "محفظة إلكترونية",
  instapay: "تحويل فوري",
  wallet: "محفظة إلكترونية",
};

const INVOICE_TYPE_LABELS: Record<string, { type: SalesInvoiceRecord["type"]; typeName: string }> = {
  pos_quick: { type: "pos_quick", typeName: "كاشير سريع" },
  standard: { type: "standard", typeName: "فاتورة مبيعات" },
  wholesale: { type: "wholesale", typeName: "فاتورة جملة" },
  delivery: { type: "delivery", typeName: "توصيل منازل" },
  takeaway: { type: "takeaway", typeName: "تيك أواي" },
  quotation: { type: "quotation", typeName: "عرض سعر" },
};

function mapSalesInvoice(row: Record<string, unknown>): SalesInvoiceRecord {
  const created = String(row.created_at ?? "");
  const date = created.slice(0, 10);
  const time = created.includes("T") ? created.slice(11, 19) : "";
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
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoiceRecord | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);

  const [voidTarget, setVoidTarget] = useState<SalesInvoiceRecord | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchInvoices = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/sales/invoices?search=${encodeURIComponent(search)}&per_page=100`;
      if (statusFilter !== "all") url += `&status=${encodeURIComponent(statusFilter)}`;
      const paymentApiMap: Record<string, string> = {
        نقدي: "cash",
        فيزا: "card",
        آجل: "credit",
        "محفظة إلكترونية": "wallet",
      };
      if (paymentFilter !== "all" && paymentApiMap[paymentFilter]) {
        url += `&payment_method=${paymentApiMap[paymentFilter]}`;
      }

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success") {
        const rows = (data.data?.data ?? data.data ?? []) as Record<string, unknown>[];
        setInvoices(rows.map(mapSalesInvoice));
      } else {
        setInvoices([]);
      }
    } catch (err) {
      console.error("Error fetching sales invoices:", err);
      setInvoices([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, paymentFilter]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      search === "" ||
      inv.id.toLowerCase().includes(search.toLowerCase()) ||
      inv.customer.toLowerCase().includes(search.toLowerCase()) ||
      (inv.customerPhone && inv.customerPhone.includes(search));

    const matchesPayment = paymentFilter === "all" || inv.paymentMethod === paymentFilter;
    const matchesType = typeFilter === "all" || inv.type === typeFilter;
    const matchesStatus = statusFilter === "all" || inv.status === statusFilter;

    return matchesSearch && matchesPayment && matchesType && matchesStatus;
  });

  const totalSalesRevenue = invoices
    .filter((i) => i.status !== "voided")
    .reduce((sum, i) => sum + i.total, 0);
  const totalCashInDrawer = invoices
    .filter((i) => i.status !== "voided" && i.paymentMethod === "نقدي")
    .reduce((sum, i) => sum + i.paid, 0);
  const totalCardSales = invoices
    .filter((i) => i.status !== "voided" && i.paymentMethod === "فيزا")
    .reduce((sum, i) => sum + i.paid, 0);
  const totalCreditSales = invoices
    .filter((i) => i.status !== "voided" && i.remaining > 0)
    .reduce((sum, i) => sum + i.remaining, 0);

  const handleAuthorizedVoid = async (overrideData: any) => {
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
      const data = await res.json();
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
          text: data.message || "تعذر إلغاء الفاتورة",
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
    const header = ["رقم الفاتورة", "التاريخ", "الوقت", "العميل", "طريقة الدفع", "الإجمالي", "الحالة"];
    const lines = filteredInvoices.map((inv) =>
      [inv.id, inv.date, inv.time, inv.customer, inv.paymentMethod, inv.total.toFixed(2), inv.status]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = "\uFEFF" + [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            statusBanner.type === "success"
              ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#0A3A2C]"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. TOP HEADER & QUICK ACTIONS */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-primary/10 text-primary rounded-xl">
              <ReceiptText className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-black text-foreground">
              سجل فواتير المبيعات ونقاط البيع
            </h2>
          </div>
          <p className="text-xs text-text-muted mt-1">
            متابعة كافة فواتير البيع المباشر، التوصيل، الآجل، فواتير الورديات، وإعادة الطباعة
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/admin/pos"
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-all"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>شاشة الكاشير السريع (F1-F12)</span>
          </Link>

          <Link
            href="/admin/sales/invoices/new"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>فاتورة مبيعات جديدة</span>
          </Link>
        </div>
      </div>

      {/* 2. SUB-PAGES NAVIGATION CARDS */}
      <div data-tour="sales-quick-nav" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/admin/sales/shift-invoices"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">فواتير الوردية الحالية</h4>
            <p className="text-[10px] text-text-muted">متابعة نقدية الدرج وتقرير الإغلاق</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/held-invoices"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <Layers className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">الفواتير المعلقة</h4>
            <p className="text-[10px] text-text-muted">استرجاع مسودات البيع F9</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/returns"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-red-50 text-red-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">سجل المرتجعات</h4>
            <p className="text-[10px] text-text-muted">فواتير الاسترجاع والرد</p>
          </div>
        </Link>

        <Link
          href="/admin/sales/price-checker"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <Eye className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">فاحص الأسعار</h4>
            <p className="text-[10px] text-text-muted">شاشة استعلام العملاء</p>
          </div>
        </Link>
      </div>

      {/* 3. KPI FINANCIAL SUMMARY */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>إجمالي المبيعات</span>
            <ReceiptText className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-foreground font-mono">{money(totalSalesRevenue)}</div>
          <div className="text-[10px] text-text-muted mt-1">
            {formatArNumber(invoices.length)} فواتير مسجلة
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>النقدية في الدرج</span>
            <Coins className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-[#0A3A2C] font-mono">{money(totalCashInDrawer)}</div>
          <div className="text-[10px] text-primary font-bold mt-1">
            جاهزة للتسوية عند إغلاق الوردية
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>مدفوعات الفيزا والشبكة</span>
            <CreditCard className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-blue-700 font-mono">{money(totalCardSales)}</div>
          <div className="text-[10px] text-text-muted mt-1">
            حسابات بنكية وماكينات الدفع
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>المبيعات الآجلة (ديون)</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-black text-amber-600 font-mono">{money(totalCreditSales)}</div>
          <div className="text-[10px] text-amber-700 mt-1">مستحقة في حسابات العملاء</div>
        </div>
      </div>

      {/* 4. FILTERS & SEARCH BAR */}
      <div data-tour="sales-search-bar" className="bg-white p-4 rounded-2xl border border-border shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-text-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث برقم الفاتورة، اسم العميل، أو رقم الهاتف..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl pr-10 pl-3 py-2.5 text-xs font-semibold outline-none focus:border-primary focus:bg-white transition-all text-foreground"
            />
          </div>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
          >
            <option value="all">كل طرق الدفع</option>
            <option value="نقدي">نقدي</option>
            <option value="فيزا">فيزا / بطاقة بنكية</option>
            <option value="آجل">آجل</option>
            <option value="محفظة إلكترونية">محفظة إلكترونية</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
          >
            <option value="all">كل أنواع الفواتير</option>
            <option value="pos_quick">كاشير سريع</option>
            <option value="standard">فاتورة عادية</option>
            <option value="wholesale">فاتورة جملة</option>
            <option value="delivery">توصيل منازل</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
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
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border bg-gray-50/70 flex items-center justify-between">
          <span className="text-xs font-black text-foreground">
            فواتير المبيعات المسجلة ({formatArNumber(filteredInvoices.length)})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void printReportPdf({
                  document_type: "financial_report",
                  title: "قائمة فواتير المبيعات",
                  columns: ["رقم الفاتورة", "التاريخ", "العميل", "طريقة الدفع", "الإجمالي", "الحالة"],
                  rows: invoices.map((inv) => [inv.id, inv.date, inv.customer, inv.paymentMethod, inv.total.toFixed(2), inv.status]),
                }).catch((err) => setStatusBanner({ type: "error", text: err instanceof Error ? err.message : "تعذرت طباعة التقرير" }));
              }}
              className="flex items-center gap-1 px-3 py-1.5 bg-white border border-border rounded-xl text-xs font-bold text-text-muted hover:text-foreground cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1 px-3 py-1.5 bg-white border border-border rounded-xl text-xs font-bold text-text-muted hover:text-foreground cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم الفاتورة</th>
                <th className="py-3.5 px-4">التاريخ والوقت</th>
                <th className="py-3.5 px-4">الكاشير / الفرع</th>
                <th className="py-3.5 px-4">العميل</th>
                <th className="py-3.5 px-4">النوع والأصناف</th>
                <th className="py-3.5 px-4">طريقة الدفع</th>
                <th className="py-3.5 px-4">الإجمالي الصافي</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل فواتير المبيعات...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted">
                    <ReceiptText className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد فواتير مبيعات مسجلة</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.rawId || inv.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-primary">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoice(inv);
                          setViewModalOpen(true);
                        }}
                        className="hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{inv.id}</span>
                        <ArrowUpRight className="w-3 h-3 text-text-muted" />
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground block font-mono">{inv.time || "—"}</span>
                      <span className="text-[10px] text-text-muted font-mono">{inv.date}</span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground block">{inv.cashier}</span>
                      <span className="text-[10px] text-text-muted">{inv.branch}</span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground block">{inv.customer}</span>
                      {inv.customerPhone && (
                        <span className="text-[10px] text-text-muted font-mono">{inv.customerPhone}</span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 bg-gray-100 rounded text-[11px] font-bold text-gray-800 block w-fit">
                        {inv.typeName}
                      </span>
                      <span className="text-[10px] text-text-muted mt-0.5 block">
                        {formatArNumber(inv.itemsCount)} أصناف
                      </span>
                    </td>

                    <td className="py-3 px-4 font-bold text-foreground">
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md text-[11px] border border-blue-200 block w-fit">
                        {inv.paymentMethod}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span className="text-sm font-black text-foreground block font-mono">
                        {money(inv.total)}
                      </span>
                      {inv.remaining > 0 && (
                        <span className="text-[10px] text-amber-600 font-bold block font-mono">
                          متبقي آجل: {money(inv.remaining)}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {inv.status === "completed" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                          مكتملة
                        </span>
                      )}
                      {inv.status === "partially_returned" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          مرتجع جزئي
                        </span>
                      )}
                      {inv.status === "fully_returned" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                          مرتجع كامل
                        </span>
                      )}
                      {inv.status === "voided" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          ملغاة
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          title="معاينة الفاتورة كاملة"
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setViewModalOpen(true);
                          }}
                          className="p-1.5 text-text-muted hover:text-primary hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          title="طباعة"
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setViewModalOpen(true);
                          }}
                          className="p-1.5 text-text-muted hover:text-primary hover:bg-[#ECFDF5] rounded-lg transition-colors cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        <Link
                          href={`/admin/sales/returns/new?invoice_id=${encodeURIComponent(inv.id)}`}
                          title="إصدار مرتجع لهذه الفاتورة"
                          className="p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </Link>

                        {inv.status !== "voided" && (
                          <button
                            type="button"
                            title="إلغاء الفاتورة بالكامل (بصلاحية مدير)"
                            onClick={() => setVoidTarget(inv)}
                            className="p-1.5 text-text-muted hover:text-danger hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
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
      </div>

      {/* VIEW INVOICE FULL DETAILS */}
      {viewModalOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-border animate-in zoom-in-95 duration-200 text-foreground space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-primary/10 text-primary rounded-xl">
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">
                    تفاصيل الفاتورة: {selectedInvoice.id}
                  </h3>
                  <p className="text-xs text-text-muted font-mono">
                    {selectedInvoice.date} • {selectedInvoice.time} • بواسطة: {selectedInvoice.cashier}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto border border-border rounded-2xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 text-text-muted font-bold">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">الوحدة</th>
                    <th className="py-2.5 px-3">الكمية</th>
                    <th className="py-2.5 px-3">السعر</th>
                    <th className="py-2.5 px-3">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {selectedInvoice.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="py-2.5 px-3 font-bold text-foreground">{it.name}</td>
                      <td className="py-2.5 px-3 text-text-muted">{it.unit}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-primary">
                        {formatArNumber(it.qty)}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{money(it.price)}</td>
                      <td className="py-2.5 px-3 font-mono font-black text-foreground">
                        {money(it.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-gray-50 p-4 rounded-2xl border border-border space-y-2 text-xs">
              <div className="flex justify-between text-text-muted">
                <span>المجموع الفرعي:</span>
                <span className="font-mono">{money(selectedInvoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-text-muted">
                <span>الخصم المباشر:</span>
                <span className="font-mono text-primary">
                  {selectedInvoice.discount > 0 ? `-${money(selectedInvoice.discount)}` : money(0)}
                </span>
              </div>
              <div className="flex justify-between text-text-muted">
                <span>الضريبة:</span>
                <span className="font-mono">{money(selectedInvoice.tax)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-foreground pt-2 border-t border-border">
                <span>صافي الفاتورة النهائي:</span>
                <span className="text-primary font-mono">{money(selectedInvoice.total)}</span>
              </div>
              <div className="flex justify-between text-xs text-text-muted pt-1">
                <span>المدفوع ({selectedInvoice.paymentMethod}):</span>
                <span className="font-mono font-bold text-foreground">{money(selectedInvoice.paid)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border">
              {selectedInvoice.status !== "voided" ? (
                <button
                  type="button"
                  onClick={() => setVoidTarget(selectedInvoice)}
                  className="px-4 py-2 bg-red-50 hover:bg-red-100 text-danger text-xs font-bold rounded-xl cursor-pointer"
                >
                  إلغاء الفاتورة
                </button>
              ) : (
                <span className="text-xs font-bold text-rose-600">هذه الفاتورة ملغاة</span>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="flex items-center gap-1 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-md cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة / تحميل PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-foreground text-xs font-bold rounded-xl cursor-pointer"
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
