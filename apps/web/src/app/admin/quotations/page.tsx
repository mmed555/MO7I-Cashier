"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Send,
  Printer,
  Trash2,
  Eye,
  RefreshCw,
  Sparkles,
  User,
  Calendar,
  AlertCircle,
  FileCheck,
  ChevronRight,
  X
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import { EmptyState } from "@/components/ui/empty-state";
import type { PriceQuotation, PriceQuotationStatus, PriceQuotationItem } from "@mo7i/shared-types";
import { authFetch } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";

export default function QuotationsPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const [quotations, setQuotations] = useState<PriceQuotation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Create Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<PriceQuotation | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [convertingId, setConvertingId] = useState<number | null>(null);

  // Form Fields
  const [formQuoteNumber, setFormQuoteNumber] = useState("");
  const [formCustomerId, setFormCustomerId] = useState<string>("");
  const [formCustomerName, setFormCustomerName] = useState("");
  const [formCustomerPhone, setFormCustomerPhone] = useState("");
  const [formValidUntil, setFormValidUntil] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formTerms, setFormTerms] = useState("يسري هذا العرض لمدة 30 يوماً من تاريخ إصداره. الأسعار شاملة ضريبة القيمة المضافة.");

  // Products & Customers for dropdowns
  const [availableProducts, setAvailableProducts] = useState<any[]>([]);
  const [availableCustomers, setAvailableCustomers] = useState<any[]>([]);

  // Line items state
  const [formItems, setFormItems] = useState<
    Array<{
      product_id?: number | null;
      product_name: string;
      unit_name: string;
      quantity: number;
      unit_price: number;
      discount_rate: number;
      tax_rate: number;
      total_amount: number;
    }>
  >([
    {
      product_id: null,
      product_name: "",
      unit_name: "حبة",
      quantity: 1,
      unit_price: 0,
      discount_rate: 0,
      tax_rate: 15,
      total_amount: 0,
    },
  ]);

  const fetchQuotations = async () => {
    setIsLoading(true);
    try {
      let url = `/api/quotations?per_page=100`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (statusFilter !== "all") url += `&status=${statusFilter}`;

      const res = await authFetch(url);
      const data = await res.json();
      if (data.success && data.data) {
        setQuotations(data.data.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDependencies = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        authFetch("/api/products?per_page=100"),
        authFetch("/api/customers?per_page=100"),
      ]);
      const pData = await pRes.json();
      const cData = await cRes.json();
      setAvailableProducts(Array.isArray(pData) ? pData : pData?.data?.data || pData?.data || []);
      setAvailableCustomers(cData?.data?.data || []);
    } catch (e) {}
  };

  useEffect(() => {
    fetchQuotations();
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    fetchDependencies();
  }, []);

  const openCreateModal = () => {
    const defaultQuoteNum = "QUO-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
    setFormQuoteNumber(defaultQuoteNum);
    setFormCustomerId("");
    setFormCustomerName("");
    setFormCustomerPhone("");
    setFormValidUntil(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10));
    setFormNotes("");
    setFormItems([
      {
        product_id: null,
        product_name: "",
        unit_name: "حبة",
        quantity: 1,
        unit_price: 0,
        discount_rate: 0,
        tax_rate: 15,
        total_amount: 0,
      },
    ]);
    setIsCreateModalOpen(true);
  };

  const handleProductSelect = (index: number, productIdStr: string) => {
    const prodId = parseInt(productIdStr);
    const prod = availableProducts.find((p) => p.id === prodId);
    if (!prod) return;

    setFormItems((prev) => {
      const copy = [...prev];
      const price = Number(prod.sale_price) || Number(prod.price) || 0;
      copy[index] = {
        ...copy[index],
        product_id: prod.id,
        product_name: prod.name,
        unit_name: prod.unit || "حبة",
        unit_price: price,
        total_amount: calculateLineTotal(copy[index].quantity, price, copy[index].discount_rate, copy[index].tax_rate),
      };
      return copy;
    });
  };

  const updateItemField = (index: number, field: string, val: any) => {
    setFormItems((prev) => {
      const copy = [...prev];
      const item = { ...copy[index], [field]: val };
      item.total_amount = calculateLineTotal(
        Number(item.quantity) || 0,
        Number(item.unit_price) || 0,
        Number(item.discount_rate) || 0,
        Number(item.tax_rate) || 0
      );
      copy[index] = item;
      return copy;
    });
  };

  const calculateLineTotal = (qty: number, price: number, discountRate: number, taxRate: number) => {
    const sub = qty * price;
    const disc = (sub * discountRate) / 100;
    const taxable = Math.max(0, sub - disc);
    const tax = (taxable * taxRate) / 100;
    return Math.round((taxable + tax) * 100) / 100;
  };

  const addItemRow = () => {
    setFormItems((prev) => [
      ...prev,
      {
        product_id: null,
        product_name: "",
        unit_name: "حبة",
        quantity: 1,
        unit_price: 0,
        discount_rate: 0,
        tax_rate: 15,
        total_amount: 0,
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    if (formItems.length === 1) return;
    setFormItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Grand summary calculations
  const summarySubtotal = formItems.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0);
  const summaryDiscount = formItems.reduce((sum, i) => sum + ((Number(i.quantity) || 0) * (Number(i.unit_price) || 0) * (Number(i.discount_rate) || 0)) / 100, 0);
  const summaryTax = formItems.reduce((sum, i) => {
    const sub = (Number(i.quantity) || 0) * (Number(i.unit_price) || 0);
    const disc = (sub * (Number(i.discount_rate) || 0)) / 100;
    return sum + (Math.max(0, sub - disc) * (Number(i.tax_rate) || 0)) / 100;
  }, 0);
  const summaryTotal = Math.max(0, summarySubtotal - summaryDiscount + summaryTax);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formItems.length === 0 || !formItems[0].product_name) {
      alert("يرجى إدخال صنف واحد على الأقل في عرض السعر");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        quote_number: formQuoteNumber,
        customer_id: formCustomerId ? parseInt(formCustomerId) : null,
        customer_name: formCustomerName,
        customer_phone: formCustomerPhone,
        valid_until: formValidUntil,
        notes: formNotes,
        terms_conditions: formTerms,
        items: formItems.map((i) => ({
          product_id: i.product_id,
          product_name: i.product_name,
          unit_name: i.unit_name,
          quantity: parseFloat(i.quantity.toString()) || 1,
          unit_price: parseFloat(i.unit_price.toString()) || 0,
          discount_rate: parseFloat(i.discount_rate.toString()) || 0,
          tax_rate: parseFloat(i.tax_rate.toString()) || 0,
        })),
      };

      const res = await authFetch("/api/quotations", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setIsCreateModalOpen(false);
        fetchQuotations();
      } else {
        alert(data.message || "حدث خطأ أثناء حفظ عرض السعر");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertToInvoice = async (quotation: PriceQuotation) => {
    if (!confirm(`هل أنت متأكد من تحويل عرض السعر (${quotation.quote_number}) إلى فاتورة مبيعات معتمدة؟`)) {
      return;
    }

    setConvertingId(quotation.id);
    try {
      const res = await authFetch(`/api/quotations/${quotation.id}/convert`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        alert(`✅ تم تحويل عرض السعر بنجاح إلى فاتورة مبيعات رقم: ${data.data.invoice_no}`);
        fetchQuotations();
      } else {
        alert(data.message || "فشل تحويل عرض السعر");
      }
    } catch (err) {
      alert("حدث خطأ أثناء تحويل عرض السعر");
    } finally {
      setConvertingId(null);
    }
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    try {
      await authFetch(`/api/quotations/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: newStatus }),
      });
      fetchQuotations();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف عرض السعر؟")) return;
    try {
      const res = await authFetch(`/api/quotations/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        fetchQuotations();
      } else {
        alert(data.message || "تعذر حذف عرض السعر");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // KPIs
  const totalCount = quotations.length;
  const draftCount = quotations.filter((q) => q.status === "draft").length;
  const acceptedCount = quotations.filter((q) => q.status === "accepted").length;
  const convertedCount = quotations.filter((q) => q.status === "converted").length;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
            <FileText className="size-4" />
            <span>نظام عروض الأسعار والمقايسات الرسمية</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            عروض الأسعار (Price Quotations)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            إصدار عروض أسعار تفصيلية، حساب الضرائب والخصومات، وتحويلها بنقرة واحدة إلى فواتير مبيعات
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 transition-all cursor-pointer"
        >
          <Plus className="size-4" />
          <span>إنشاء عرض سعر جديد</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">إجمالي عروض الأسعار</span>
            <FileText className="size-4 text-slate-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">مسجلة بالنظام</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-amber-100 bg-amber-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-amber-700 mb-2">
            <span className="text-xs font-semibold">مسودات معلقة (Draft)</span>
            <Clock className="size-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-800">{draftCount}</div>
          <div className="text-[11px] text-amber-600 mt-1">بانتظار المراجعة والإرسال</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-100 bg-blue-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-blue-700 mb-2">
            <span className="text-xs font-semibold">عروض مقبولة (Accepted)</span>
            <CheckCircle2 className="size-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-800">{acceptedCount}</div>
          <div className="text-[11px] text-blue-600 mt-1">جاهزة للتحويل لفواتير مبيعات</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#DCFCE7] bg-[#ECFDF5]/20 shadow-2xs">
          <div className="flex items-center justify-between text-[#0A3A2C] mb-2">
            <span className="text-xs font-semibold">تم تحويلها لفواتير</span>
            <FileCheck className="size-4 text-primary" />
          </div>
          <div className="text-2xl font-black text-[#0F4C3A]">{convertedCount}</div>
          <div className="text-[11px] text-primary mt-1">فواتير مبيعات معتمدة</div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: "كافة العروض" },
            { id: "draft", label: "مسودة" },
            { id: "sent", label: "مرسل للعميل" },
            { id: "accepted", label: "مقبول" },
            { id: "converted", label: "محول لفاتورة" },
            { id: "rejected", label: "مرفوض" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="size-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="ابحث برقم العرض أو العميل..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {/* Quotations Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : quotations.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="لا توجد عروض أسعار"
            description="أنشئ عرض سعر للعميل ببنود وشروط صلاحية، ثم حوّله إلى فاتورة عند الموافقة."
            actionLabel="عرض سعر جديد"
            onAction={() => setIsCreateModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4">رقم العرض</th>
                  <th className="py-3 px-4">العميل</th>
                  <th className="py-3 px-4">عدد الأصناف</th>
                  <th className="py-3 px-4">إجمالي القيمة</th>
                  <th className="py-3 px-4">تاريخ الصلاحية</th>
                  <th className="py-3 px-4 text-center">الحالة</th>
                  <th className="py-3 px-4 text-center">الإجراءات والتحويل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((quo) => {
                  return (
                    <tr key={quo.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {quo.quote_number}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                          {quo.created_at ? quo.created_at.substring(0, 10) : ""}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">
                          {quo.customer_name || quo.customer?.name || "عميل غير محدد"}
                        </div>
                        {quo.customer_phone && (
                          <div className="text-[11px] text-slate-400 font-mono">{quo.customer_phone}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-slate-700">
                        {quo.items?.length || 0} أصناف
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-black text-sm text-slate-900">
                          {quo.total_amount} <span className="text-xs text-slate-400 font-normal">{symbol}</span>
                        </span>
                        {Number(quo.discount_amount) > 0 && (
                          <div className="text-[10px] text-primary">وفر {quo.discount_amount} {symbol}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500 font-mono">
                        {quo.valid_until ? quo.valid_until.substring(0, 10) : "مفتوح"}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {quo.status === "draft" && (
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 px-2.5 py-1 rounded-full text-[10px] font-bold border border-amber-200/60">
                            <Clock className="size-3" /> مسودة
                          </span>
                        )}
                        {quo.status === "sent" && (
                          <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 px-2.5 py-1 rounded-full text-[10px] font-bold border border-blue-200/60">
                            <Send className="size-3" /> مرسل
                          </span>
                        )}
                        {quo.status === "accepted" && (
                          <span className="inline-flex items-center gap-1 bg-[#ECFDF5] text-[#0F4C3A] px-2.5 py-1 rounded-full text-[10px] font-bold border border-[#BBF7D0]/60">
                            <CheckCircle2 className="size-3" /> مقبول
                          </span>
                        )}
                        {quo.status === "converted" && (
                          <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-800 px-2.5 py-1 rounded-full text-[10px] font-bold border border-purple-200/60">
                            <FileCheck className="size-3" /> محول لفاتورة
                          </span>
                        )}
                        {quo.status === "rejected" && (
                          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 px-2.5 py-1 rounded-full text-[10px] font-bold border border-rose-200/60">
                            مرفوض
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {/* Preview Details */}
                          <button
                            onClick={() => {
                              setSelectedQuotation(quo);
                              setIsDetailModalOpen(true);
                            }}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            title="معاينة وطباعة"
                          >
                            <Eye className="size-3.5" />
                          </button>

                          {/* One-Click Convert Button */}
                          {quo.status !== "converted" && (
                            <button
                              onClick={() => handleConvertToInvoice(quo)}
                              disabled={convertingId === quo.id}
                              className="inline-flex items-center gap-1 bg-[#ECFDF5] hover:bg-[#DCFCE7] text-[#0F4C3A] px-2.5 py-1 rounded-lg text-[10px] font-bold border border-[#BBF7D0] transition-colors cursor-pointer disabled:opacity-50"
                              title="تحويل فوري إلى فاتورة مبيعات معتمدة"
                            >
                              <Sparkles className="size-3 text-primary" />
                              <span>{convertingId === quo.id ? "جاري التحويل..." : "تحويل لفاتورة"}</span>
                            </button>
                          )}

                          {/* Delete if not converted */}
                          {quo.status !== "converted" && (
                            <button
                              onClick={() => handleDelete(quo.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              title="حذف"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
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

      {/* Create Quotation Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
              <h2 className="text-base font-black text-slate-900">إنشاء عرض سعر رسمي جديد</h2>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-4 space-y-4 overflow-y-auto flex-1 text-xs">
              {/* Top details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رقم عرض السعر *</label>
                  <input
                    type="text"
                    required
                    value={formQuoteNumber}
                    onChange={(e) => setFormQuoteNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">اختيار العميل</label>
                  <select
                    value={formCustomerId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setFormCustomerId(cid);
                      const found = availableCustomers.find((c) => c.id === parseInt(cid));
                      if (found) {
                        setFormCustomerName(found.name);
                        setFormCustomerPhone(found.phone_1 || "");
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                  >
                    <option value="">-- عميل نقدي أو مخصص --</option>
                    {availableCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone_1 || c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">صلاحية العرض حتى</label>
                  <input
                    type="date"
                    dir="ltr"
                    lang="en"
                    value={formValidUntil}
                    onChange={(e) => setFormValidUntil(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-left font-mono"
                  />
                </div>
              </div>

              {/* Customer direct input if not from list */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم العميل / الجهة</label>
                  <input
                    type="text"
                    placeholder="مثال: شركة التطوير العمراني"
                    value={formCustomerName}
                    onChange={(e) => setFormCustomerName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">هاتف التواصل</label>
                  <input
                    type="text"
                    placeholder="05XXXXXXXX"
                    value={formCustomerPhone}
                    onChange={(e) => setFormCustomerPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Line items table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-bold text-slate-800">بنود وأصناف عرض السعر</span>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="text-primary hover:text-[#0A3A2C] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" /> إضافة سطر
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/60 text-[10px] text-slate-600 font-bold border-b border-slate-200">
                        <th className="py-2 px-3">الصنف / الوصف</th>
                        <th className="py-2 px-3 w-20">الكمية</th>
                        <th className="py-2 px-3 w-28">السعر ({currencyCode})</th>
                        <th className="py-2 px-3 w-20">خصم %</th>
                        <th className="py-2 px-3 w-20">ضريبة %</th>
                        <th className="py-2 px-3 w-28">الإجمالي</th>
                        <th className="py-2 px-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {formItems.map((item, idx) => (
                        <tr key={idx} className="bg-white">
                          <td className="p-2">
                            <div className="space-y-1">
                              {availableProducts.length > 0 && (
                                <select
                                  value={item.product_id || ""}
                                  onChange={(e) => handleProductSelect(idx, e.target.value)}
                                  className="w-full p-1 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                >
                                  <option value="">-- اختر صنف جاهز من المخزون --</option>
                                  {availableProducts.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name} ({p.sale_price || p.price} {symbol})
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="text"
                                required
                                placeholder="اسم الصنف أو التوصيف..."
                                value={item.product_name}
                                onChange={(e) => updateItemField(idx, "product_name", e.target.value)}
                                className="w-full p-1 text-xs border border-slate-200 rounded font-medium"
                              />
                            </div>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={item.quantity}
                              onChange={(e) => updateItemField(idx, "quantity", parseFloat(e.target.value) || 0)}
                              className="w-full p-1 text-xs border border-slate-200 rounded font-mono text-center"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.unit_price}
                              onChange={(e) => updateItemField(idx, "unit_price", parseFloat(e.target.value) || 0)}
                              className="w-full p-1 text-xs border border-slate-200 rounded font-mono text-center"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              value={item.discount_rate}
                              onChange={(e) => updateItemField(idx, "discount_rate", parseFloat(e.target.value) || 0)}
                              className="w-full p-1 text-xs border border-slate-200 rounded font-mono text-center"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={item.tax_rate}
                              onChange={(e) => updateItemField(idx, "tax_rate", parseFloat(e.target.value) || 0)}
                              className="w-full p-1 text-xs border border-slate-200 rounded font-mono text-center"
                            />
                          </td>
                          <td className="p-2 font-mono font-bold text-slate-900 text-left">
                            {item.total_amount.toFixed(2)}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeItemRow(idx)}
                              disabled={formItems.length === 1}
                              className="text-slate-300 hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary calculation box */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-slate-500 text-[11px] leading-relaxed">
                  * يتم حساب الضرائب والخصومات تلقائياً لكل سطر طبقا للأنظمة المحاسبية.
                </div>
                <div className="w-full sm:w-64 space-y-1.5 font-mono text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>المجموع قبل الضريبة:</span>
                    <span>{summarySubtotal.toFixed(2)} {symbol}</span>
                  </div>
                  <div className="flex justify-between text-primary">
                    <span>مجموع الخصومات:</span>
                    <span>-{summaryDiscount.toFixed(2)} {symbol}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ضريبة القيمة المضافة:</span>
                    <span>+{summaryTax.toFixed(2)} {symbol}</span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-slate-900 pt-1.5 border-t border-slate-200">
                    <span>الصافي الإجمالي:</span>
                    <span className="text-[#0A3A2C]">{summaryTotal.toFixed(2)} {symbol}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الشروط والأحكام</label>
                  <textarea
                    rows={2}
                    value={formTerms}
                    onChange={(e) => setFormTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ملاحظات العرض</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="أي ملاحظات خاصة بالعميل..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : "حفظ عرض السعر"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details & Print Modal */}
      {isDetailModalOpen && selectedQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <FileText className="size-5 text-primary" />
                <span className="font-black text-slate-900 text-sm">
                  عرض سعر: {selectedQuotation.quote_number}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="size-3.5" />
                  <span>طباعة / PDF</span>
                </button>
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    {selectedQuotation.customer_name || selectedQuotation.customer?.name || "عميل غير محدد"}
                  </h3>
                  {selectedQuotation.customer_phone && (
                    <div className="text-slate-500 font-mono mt-0.5">{selectedQuotation.customer_phone}</div>
                  )}
                  <div className="text-[11px] text-slate-400 mt-1">
                    تاريخ الإصدار: {selectedQuotation.issue_date || selectedQuotation.created_at?.substring(0, 10)}
                  </div>
                </div>

                <div className="text-left font-mono">
                  <div className="font-bold text-slate-500 text-[11px]">حالة العرض:</div>
                  <div className="font-black text-sm uppercase text-slate-900">{selectedQuotation.status}</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    صالح حتى: {selectedQuotation.valid_until || "مفتوح"}
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">الصنف</th>
                      <th className="py-2 px-3 text-center">الكمية</th>
                      <th className="py-2 px-3 text-center">سعر الوحدة</th>
                      <th className="py-2 px-3 text-center">خصم</th>
                      <th className="py-2 px-3 text-center">ضريبة</th>
                      <th className="py-2 px-3 text-left">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedQuotation.items?.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="py-2 px-3 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{item.product_name}</td>
                        <td className="py-2 px-3 font-mono text-center">{item.quantity} {item.unit_name}</td>
                        <td className="py-2 px-3 font-mono text-center">{item.unit_price}</td>
                        <td className="py-2 px-3 font-mono text-center">{item.discount_amount || 0}</td>
                        <td className="py-2 px-3 font-mono text-center">{item.tax_amount || 0}</td>
                        <td className="py-2 px-3 font-mono font-bold text-left">{item.total_amount} {symbol}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total Card */}
              <div className="flex justify-end">
                <div className="w-64 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 font-mono text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>المجموع الفرعي:</span>
                    <span>{selectedQuotation.subtotal} {symbol}</span>
                  </div>
                  <div className="flex justify-between text-primary">
                    <span>الخصم:</span>
                    <span>-{selectedQuotation.discount_amount} {symbol}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>الضريبة:</span>
                    <span>+{selectedQuotation.tax_amount} {symbol}</span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-slate-900 pt-2 border-t border-slate-200">
                    <span>الإجمالي النهائي:</span>
                    <span className="text-[#0A3A2C]">{selectedQuotation.total_amount} {symbol}</span>
                  </div>
                </div>
              </div>

              {selectedQuotation.terms_conditions && (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-[11px] text-slate-600">
                  <span className="font-bold block text-slate-800 mb-1">الشروط والأحكام:</span>
                  {selectedQuotation.terms_conditions}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedQuotation && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="quotation"
          documentId={selectedQuotation.id}
          title={`عرض سعر ${selectedQuotation.quote_number || selectedQuotation.id}`}
          filename={`quotation-${selectedQuotation.quote_number || selectedQuotation.id}.pdf`}
        />
      )}
    </div>
  );
}
