"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import Link from "next/link";
import {
  RotateCcw,
  Plus,
  Search,
  Building2,
  Eye,
  X,
  Printer,
  Trash2,
  Wallet,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { PurchaseReturn, PurchaseReturnRefundMethod, Supplier, Warehouse } from "@/lib/domain-types";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";

interface ProductUnitOption {
  id: number | null;
  name: string;
  unit_type?: string;
  factor: number;
  is_default_purchase?: boolean;
  is_default_sale?: boolean;
  purchase_price: number;
}

interface ProductOption {
  id: number;
  name: string;
  barcode: string;
  purchase_price: number;
  unit: string;
  units: ProductUnitOption[];
}

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  code?: string;
  current_balance: number;
}

interface ReturnFormLine {
  product_id: number;
  product_unit_id: number | null;
  unit_name: string;
  unit_factor: number;
  quantity: number;
  unit_price: number;
  batch_number: string;
}

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true";
  }
  return false;
}

function getDefaultPurchaseUnit(product: ProductOption): ProductUnitOption {
  return (
    product.units.find((u) => u.is_default_purchase) ??
    product.units.find((u) => u.is_default_sale) ??
    product.units[0] ?? {
      id: null,
      name: product.unit || "قطعة",
      unit_type: "base",
      factor: 1,
      is_default_purchase: true,
      purchase_price: product.purchase_price,
    }
  );
}

function resolveUnitPurchasePrice(product: ProductOption, unit: ProductUnitOption): number {
  if (Number(unit.purchase_price) > 0) return Number(unit.purchase_price);
  if (Number(product.purchase_price) > 0) {
    return Number((product.purchase_price * Math.max(0.0001, unit.factor)).toFixed(2));
  }
  return 0;
}

function mapRawReturnProduct(p: Record<string, unknown>): ProductOption {
  const baseUnitName = String(p.unit || p.base_unit || "قطعة");
  const basePurchase = Number(p.purchase_price || p.cost_price || 0);
  const rawUnits = Array.isArray(p.units) ? p.units : [];
  const units: ProductUnitOption[] = rawUnits
    .map((raw) => {
      const u = raw as Record<string, unknown>;
      return {
        id: u.id != null ? Number(u.id) : null,
        name: String(u.name || baseUnitName),
        unit_type: u.unit_type ? String(u.unit_type) : undefined,
        factor: Math.max(0.0001, Number(u.factor ?? 1)),
        is_default_purchase: parseBooleanFlag(u.is_default_purchase),
        is_default_sale: parseBooleanFlag(u.is_default_sale),
        purchase_price: Number(u.purchase_price ?? 0),
      };
    })
    .filter((u) => u.name.trim().length > 0);

  if (units.length === 0) {
    units.push({
      id: null,
      name: baseUnitName,
      unit_type: "base",
      factor: 1,
      is_default_purchase: true,
      purchase_price: basePurchase,
    });
  }

  return {
    id: Number(p.id),
    name: String(p.name || ""),
    barcode: String(p.barcode || p.sku || ""),
    purchase_price: basePurchase,
    unit: baseUnitName,
    units,
  };
}

export default function PurchaseReturnsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [selectedReturn, setSelectedReturn] = useState<PurchaseReturn | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Form State for new Return
  const [formSupplierId, setFormSupplierId] = useState("");
  const [formWarehouseId, setFormWarehouseId] = useState("");
  const [formRefundMethod, setFormRefundMethod] = useState<PurchaseReturnRefundMethod>("credit_balance");
  const [formSafeId, setFormSafeId] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formItems, setFormItems] = useState<ReturnFormLine[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const supplierOptions = useMemo<SearchableSelectOption[]>(
    () =>
      suppliers.map((sup) => {
        const balance = Number(sup.current_balance ?? 0);
        const subtitleParts = [sup.code, sup.phone].filter(Boolean);
        return {
          value: String(sup.id),
          label: sup.name,
          subtitle: subtitleParts.length > 0 ? subtitleParts.join(" • ") : undefined,
          meta: `${formatArNumber(balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`,
          metaTone: balance > 0 ? "danger" : "primary",
          searchText: [sup.code, sup.phone, sup.address].filter(Boolean).join(" "),
        };
      }),
    [suppliers, currencySymbol]
  );

  const fetchReferenceData = useCallback(async () => {
    try {
      const [supRes, whRes, safeRes, prodRes] = await Promise.all([
        authFetch("/api/suppliers"),
        authFetch("/api/inventory/warehouses"),
        authFetch("/api/treasury/safes"),
        authFetch("/api/products?pos_compact=1"),
      ]);

      if (supRes.ok) {
        const j = await supRes.json();
        const list: Supplier[] = Array.isArray(j?.data) ? j.data : [];
        setSuppliers(list);
        if (list.length > 0) setFormSupplierId(String(list[0].id));
      }

      if (whRes.ok) {
        const j = await whRes.json();
        const list: Warehouse[] = Array.isArray(j?.data) ? j.data : [];
        setWarehouses(list);
        if (list.length > 0) setFormWarehouseId(String(list[0].id));
      }

      if (safeRes.ok) {
        const j = await safeRes.json();
        const list: SafeOption[] = Array.isArray(j?.data) ? j.data : Array.isArray(j?.safes) ? j.safes : [];
        setSafes(list);
        if (list.length > 0) setFormSafeId(String(list[0].id));
      }

      if (prodRes.ok) {
        const j = await prodRes.json();
        const raw = Array.isArray(j?.data?.data) ? j.data.data : Array.isArray(j?.data) ? j.data : [];
        const mapped: ProductOption[] = raw.map((p: Record<string, unknown>) => mapRawReturnProduct(p));
        setProducts(mapped);
        if (mapped.length > 0) {
          const defaultUnit = getDefaultPurchaseUnit(mapped[0]);
          setFormItems([
            {
              product_id: mapped[0].id,
              product_unit_id: defaultUnit.id,
              unit_name: defaultUnit.name,
              unit_factor: defaultUnit.factor,
              quantity: 1,
              unit_price: resolveUnitPurchasePrice(mapped[0], defaultUnit),
              batch_number: "",
            },
          ]);
        }
      }
    } catch (err) {
      console.error("Failed to fetch reference data:", err);
    }
  }, []);

  const fetchReturns = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `/api/purchases/returns?search=${encodeURIComponent(search)}`;
      if (methodFilter !== "all") url += `&refund_method=${methodFilter}`;
      const res = await authFetch(url);
      const data = await res.json();
      if (res.ok && data.status === "success" && Array.isArray(data.data)) {
        setReturns(data.data as PurchaseReturn[]);
      } else {
        setReturns([]);
      }
    } catch (err) {
      console.error("Error fetching purchase returns:", err);
      setReturns([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, methodFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchReferenceData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchReferenceData]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchReturns();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchReturns]);

  const handlePreviewReturn = async (ret: PurchaseReturn) => {
    setSelectedReturn(ret);
    if (ret.items && ret.items.length > 0) return;
    setIsLoadingDetail(true);
    try {
      const res = await authFetch(`/api/purchases/returns/${ret.id}`);
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        setSelectedReturn(json.data as PurchaseReturn);
      }
    } catch (err) {
      console.error("Error fetching return details:", err);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const filtered = returns.filter((ret) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      ret.return_number.toLowerCase().includes(q) ||
      (ret.supplier?.name || "").toLowerCase().includes(q);

    const matchesMethod = methodFilter === "all" || ret.refund_method === methodFilter;

    return matchesSearch && matchesMethod;
  });

  const handleAddReturnRow = () => {
    if (products.length === 0) return;
    const first = products[0];
    const defaultUnit = getDefaultPurchaseUnit(first);
    setFormItems((prev) => [
      ...prev,
      {
        product_id: first.id,
        product_unit_id: defaultUnit.id,
        unit_name: defaultUnit.name,
        unit_factor: defaultUnit.factor,
        quantity: 1,
        unit_price: resolveUnitPurchasePrice(first, defaultUnit),
        batch_number: "",
      },
    ]);
  };

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);

    if (!formSupplierId || !formWarehouseId) {
      setErrorMsg("يرجى اختيار المورد والمستودع.");
      return;
    }
    if (formItems.length === 0) {
      setErrorMsg("يرجى إضافة صنف واحد على الأقل للمرتجع.");
      return;
    }
    if (formRefundMethod === "safe_refund" && !formSafeId) {
      setErrorMsg("يرجى اختيار الخزينة المودع بها.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        supplier_id: Number(formSupplierId),
        warehouse_id: Number(formWarehouseId),
        safe_id: formRefundMethod === "safe_refund" ? Number(formSafeId) : null,
        return_date: new Date().toISOString().split("T")[0],
        refund_method: formRefundMethod,
        notes: formNotes.trim() || undefined,
        items: formItems.map((it) => ({
          product_id: it.product_id,
          product_unit_id: it.product_unit_id,
          unit_name: it.unit_name,
          unit_factor: it.unit_factor,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
          batch_number: it.batch_number.trim() || undefined,
        })),
      };

      const res = await authFetch("/api/purchases/returns", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") {
        throw new Error(json.message || "فشل تسجيل مرتجع الشراء");
      }

      setFeedbackMsg(json.message || "تم تسجيل مرتجع الشراء وخصم المخزون بنجاح.");
      setIsNewModalOpen(false);
      setFormNotes("");
      fetchReturns();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ غير متوقع");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedbackMsg && (
        <div className="p-4 bg-[#22C55E]/10 border border-[#22C55E]/30 text-primary rounded-2xl text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin/purchases" className="text-xs text-text-muted hover:text-primary transition-colors">
              المشتريات والموردين
            </Link>
            <span className="text-xs text-text-muted">/</span>
            <span className="text-xs font-bold text-foreground">مرتجعات المشتريات</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-primary" />
            <span>سجل مرتجعات المشتريات للموردين</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            إرجاع البضاعة المعيبة أو الزائدة للمورد وخصم الكمية من المخازن وتحديث الأرصدة
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMsg(null);
            setIsNewModalOpen(true);
          }}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>تسجيل مرتجع شراء جديد</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم المرتجع أو اسم المورد..."
              className="w-full bg-accent/40 border border-border rounded-xl pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-primary transition-all"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">كافة طرق الاسترداد</option>
            <option value="credit_balance">إضافة لرصيد الحساب الدائن</option>
            <option value="safe_refund">استرداد نقدي بالخزينة</option>
          </select>
        </div>

        <div className="text-xs text-text-muted font-bold">
          <span>إجمالي المرتجعات: {filtered.length} عملية</span>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-accent/40 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">رقم المرتجع</th>
                <th className="py-3.5 px-4">تاريخ المرتجع</th>
                <th className="py-3.5 px-4">المورد والشركة</th>
                <th className="py-3.5 px-4">المستودع المخصوم منه</th>
                <th className="py-3.5 px-4">الفاتورة المرتبطة</th>
                <th className="py-3.5 px-4">قيمة المرتجع</th>
                <th className="py-3.5 px-4">طريقة التسوية المالية</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل مرتجعات الشراء...
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map((ret) => (
                  <tr key={ret.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{ret.return_number}</td>
                    <td className="py-3.5 px-4 text-text-muted">{formatArDate(ret.return_date)}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">{ret.supplier?.name || "—"}</td>
                    <td className="py-3.5 px-4 text-text-muted">{ret.warehouse?.name || "—"}</td>
                    <td className="py-3.5 px-4 text-text-muted">
                      {ret.invoice?.invoice_number ?? "مرتجع مباشر بدون فاتورة"}
                    </td>
                    <td className="py-3.5 px-4 font-black text-foreground">
                      {formatArNumber(ret.total_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4">
                      {ret.refund_method === "credit_balance" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                          <Building2 className="w-3.5 h-3.5" />
                          تخفيض مديونية المورد
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#22C55E]/10 text-primary border border-[#22C55E]/20">
                          <Wallet className="w-3.5 h-3.5" />
                          إيداع نقدي بالخزينة
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handlePreviewReturn(ret)}
                        className="inline-flex items-center gap-1 bg-accent hover:bg-accent/80 text-foreground px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                      >
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        <span>معاينة</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <RotateCcw className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد مرتجعات شراء مسجلة</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Return Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">تسجيل إذن مرتجع شراء جديد</h3>
                  <p className="text-xs text-text-muted">خصم البضاعة من المستودع وتخفيض مديونية المورد</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReturn} className="p-6 overflow-y-auto space-y-4 text-xs">
              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-700 rounded-xl font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-foreground block mb-1">المورد</label>
                  <SearchableSelect
                    value={formSupplierId}
                    options={supplierOptions}
                    onChange={setFormSupplierId}
                    ariaLabel="المورد"
                    placeholder="-- اختر المورد --"
                    searchPlaceholder="ابحث باسم المورد أو الكود أو الهاتف..."
                    emptyLabel="لا يوجد موردون مسجلون"
                    buttonClassName="bg-accent/40"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">المستودع المراد الخصم منه</label>
                  <select
                    value={formWarehouseId}
                    onChange={(e) => setFormWarehouseId(e.target.value)}
                    required
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="">-- اختر المستودع --</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">طريقة التسوية المالية</label>
                  <select
                    value={formRefundMethod}
                    onChange={(e) => setFormRefundMethod(e.target.value as PurchaseReturnRefundMethod)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="credit_balance">إضافة لرصيد الحساب (تخفيض مديونية المورد)</option>
                    <option value="safe_refund">استرداد نقدي بالخزينة فوراً</option>
                  </select>
                </div>

                {formRefundMethod === "safe_refund" && (
                  <div>
                    <label className="font-bold text-foreground block mb-1">الخزينة المودع بها</label>
                    <select
                      value={formSafeId}
                      onChange={(e) => setFormSafeId(e.target.value)}
                      required
                      className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                    >
                      <option value="">-- اختر الخزينة --</option>
                      {safes.map((sf) => (
                        <option key={sf.id} value={sf.id}>
                          {sf.name_ar || sf.name || sf.code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Items Section */}
              <div className="border border-border rounded-xl p-4 bg-accent/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold block text-foreground">الأصناف المرتجعة</span>
                  <button
                    type="button"
                    onClick={handleAddReturnRow}
                    disabled={products.length === 0}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة صنف</span>
                  </button>
                </div>

                {formItems.length === 0 ? (
                  <p className="text-center text-text-muted py-3">لا توجد أصناف متاحة للإرجاع.</p>
                ) : (
                  formItems.map((item, idx) => {
                    const selectedProduct = products.find((p) => p.id === item.product_id);
                    const availableUnits = selectedProduct?.units ?? [
                      {
                        id: item.product_unit_id,
                        name: item.unit_name,
                        factor: item.unit_factor,
                        is_default_purchase: true,
                        purchase_price: item.unit_price,
                      },
                    ];
                    const unitKey = `${item.product_unit_id ?? "base"}::${item.unit_name}`;

                    return (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg bg-white/60 sm:bg-transparent p-2 sm:p-0 border border-border/60 sm:border-0">
                        <div className="sm:col-span-4">
                          <select
                            value={item.product_id}
                            onChange={(e) => {
                              const pid = Number(e.target.value);
                              const prod = products.find((p) => p.id === pid);
                              const nextUnit = prod ? getDefaultPurchaseUnit(prod) : null;
                              setFormItems(
                                formItems.map((fi, i) =>
                                  i === idx
                                    ? {
                                        ...fi,
                                        product_id: pid,
                                        product_unit_id: nextUnit?.id ?? null,
                                        unit_name: nextUnit?.name ?? fi.unit_name,
                                        unit_factor: nextUnit?.factor ?? fi.unit_factor,
                                        unit_price: prod && nextUnit ? resolveUnitPurchasePrice(prod, nextUnit) : fi.unit_price,
                                      }
                                    : fi
                                )
                              );
                            }}
                            className="w-full bg-white border border-border rounded-lg px-2.5 py-1.5 font-bold text-foreground"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <select
                            value={unitKey}
                            onChange={(e) => {
                              const chosen = availableUnits.find(
                                (u) => `${u.id ?? "base"}::${u.name}` === e.target.value
                              );
                              if (!chosen) return;
                              setFormItems(
                                formItems.map((fi, i) =>
                                  i === idx
                                    ? {
                                        ...fi,
                                        product_unit_id: chosen.id,
                                        unit_name: chosen.name,
                                        unit_factor: chosen.factor,
                                        unit_price: selectedProduct
                                          ? resolveUnitPurchasePrice(selectedProduct, chosen)
                                          : fi.unit_price,
                                      }
                                    : fi
                                )
                              );
                            }}
                            aria-label="الوحدة"
                            className="w-full bg-white border border-border rounded-lg px-2 py-1.5 font-bold text-foreground"
                          >
                            {availableUnits.map((u) => (
                              <option
                                key={`${u.id ?? "base"}::${u.name}`}
                                value={`${u.id ?? "base"}::${u.name}`}
                              >
                                {u.name}
                                {u.factor !== 1 ? ` (×${u.factor})` : ""}
                                {u.is_default_purchase ? " ★" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={item.quantity}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setFormItems(formItems.map((fi, i) => (i === idx ? { ...fi, quantity: val } : fi)));
                            }}
                            placeholder="الكمية"
                            className="w-full bg-white border border-border rounded-lg px-2 py-1.5 font-bold text-foreground"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setFormItems(formItems.map((fi, i) => (i === idx ? { ...fi, unit_price: val } : fi)));
                            }}
                            placeholder="السعر"
                            className="w-full bg-white border border-border rounded-lg px-2 py-1.5 font-bold text-foreground"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between gap-1">
                          <span className="font-black text-primary tabular-nums" dir="ltr">
                            {(item.quantity * item.unit_price).toFixed(2)} {currencySymbol}
                          </span>
                          {formItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setFormItems(formItems.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">سبب الإرجاع وملاحظات</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="بيان سبب الاسترجاع (عيوب تصنيع، تلف، انتهاء صلاحية)..."
                  className="w-full bg-accent/40 border border-border rounded-xl p-3 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="border-t border-border pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2 rounded-xl font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary text-white px-5 py-2 rounded-xl font-bold hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الترحيل..." : "تأكيد وترحيل المرتجع"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-border flex items-center justify-between bg-accent/30">
              <div>
                <h3 className="font-black text-base text-foreground">إذن مرتجع شراء: {selectedReturn.return_number}</h3>
                <p className="text-xs text-text-muted">
                  تاريخ {formatArDate(selectedReturn.return_date)} • المورد: {selectedReturn.supplier?.name || "—"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  title="طباعة / تحميل PDF"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={() => setSelectedReturn(null)}
                  className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-right">
                  <thead className="bg-accent/60 text-text-muted font-bold border-b border-border">
                    <tr>
                      <th className="py-2.5 px-3">الصنف</th>
                      <th className="py-2.5 px-3">الكمية</th>
                      <th className="py-2.5 px-3">السعر</th>
                      <th className="py-2.5 px-3">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isLoadingDetail ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-text-muted">
                          جاري تحميل التفاصيل...
                        </td>
                      </tr>
                    ) : selectedReturn.items && selectedReturn.items.length > 0 ? (
                      selectedReturn.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 px-3 font-bold text-foreground">
                            {item.product?.name ?? `صنف #${item.product_id}`}
                          </td>
                          <td className="py-2.5 px-3">{item.quantity}</td>
                          <td className="py-2.5 px-3">{Number(item.unit_price).toFixed(2)} {currencySymbol}</td>
                          <td className="py-2.5 px-3 font-black">{Number(item.subtotal).toFixed(2)} {currencySymbol}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-text-muted">
                          لا توجد بنود مسجلة
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center p-3 bg-accent/20 rounded-xl border border-border font-black text-sm">
                <span>إجمالي قيمة المرتجع:</span>
                <span className="text-primary">
                  {formatArNumber(selectedReturn.total_amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedReturn && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="purchase_return"
          documentId={selectedReturn.id}
          title={`مرتجع مشتريات ${selectedReturn.return_number || selectedReturn.id}`}
          filename={`purchase-return-${selectedReturn.return_number || selectedReturn.id}.pdf`}
        />
      )}
    </div>
  );
}
