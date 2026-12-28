"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { authFetch } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import Link from "next/link";
import {
  Wallet,
  Plus,
  Search,
  Printer,
  X,
  FileCheck2,
  Coins,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import type { Supplier, SupplierPayment, SupplierPaymentMethod } from "@/lib/domain-types";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  code?: string;
  current_balance: number;
  allow_overdraft?: boolean;
}

const ARABIC_DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

function normalizeDigits(raw: string): string {
  return raw.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGIT_MAP[ch] ?? ch);
}

function getLocalIsoDate(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().split("T")[0];
}

function formatMoneyLtr(value: number, currencySymbol: string): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${formatArNumber(safe, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currencySymbol}`;
}

function formatClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function extractList<T>(json: Record<string, unknown> | null, extraKey?: string): T[] {
  if (!json) return [];
  const ok =
    json.success === true ||
    json.status === "success" ||
    Array.isArray(json.data) ||
    (extraKey ? Array.isArray(json[extraKey]) : false);
  if (!ok) return [];
  if (Array.isArray(json.data)) return json.data as T[];
  const nested = json.data as Record<string, unknown> | null | undefined;
  if (nested && Array.isArray(nested.data)) return nested.data as T[];
  if (extraKey && Array.isArray(json[extraKey])) return json[extraKey] as T[];
  return [];
}

function blurOnWheel(e: React.WheelEvent<HTMLInputElement>) {
  e.currentTarget.blur();
}

function normalizePayment(raw: SupplierPayment): SupplierPayment {
  const safe = raw.safe as
    | (NonNullable<SupplierPayment["safe"]> & { name_ar?: string })
    | null
    | undefined;
  if (safe?.name_ar && !safe.name) {
    return { ...raw, safe: { ...safe, name: safe.name_ar } };
  }
  return raw;
}

export default function SupplierPaymentsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [payments, setPayments] = useState<SupplierPayment[]>([]);
  const [suppliersList, setSuppliersList] = useState<Supplier[]>([]);
  const [safesList, setSafesList] = useState<SafeOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingLookups, setIsRefreshingLookups] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lastLookupAt, setLastLookupAt] = useState<number | null>(null);
  const lastLookupRef = useRef<number>(0);

  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [isDisburseModalOpen, setIsDisburseModalOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<SupplierPayment | null>(null);
  const [pageSuccess, setPageSuccess] = useState<string | null>(null);

  // Form State
  const [formSupplierId, setFormSupplierId] = useState("");
  const [formSafeId, setFormSafeId] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formMethod, setFormMethod] = useState<SupplierPaymentMethod>("cash");
  const [formRefNumber, setFormRefNumber] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      const trimmedSearch = normalizeDigits(search).trim();
      if (trimmedSearch) params.set("search", trimmedSearch);
      if (methodFilter !== "all") params.set("payment_method", methodFilter);
      const query = params.toString();
      const res = await authFetch(`/api/purchases/payments${query ? `?${query}` : ""}`);
      if (!res.ok) {
        setPayments([]);
        return;
      }
      const data = (await res.json()) as Record<string, unknown>;
      const list = extractList<SupplierPayment>(data);
      setPayments(list.map(normalizePayment));
    } catch (err) {
      console.error("Error fetching supplier payments:", err);
      setPayments([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, methodFilter]);

  const fetchFormLookups = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastLookupRef.current < 2500) {
      return;
    }
    lastLookupRef.current = now;
    setIsRefreshingLookups(true);
    const errors: string[] = [];

    try {
      const [supRes, safesRes] = await Promise.allSettled([
        authFetch("/api/suppliers"),
        authFetch("/api/treasury/safes"),
      ]);

      if (supRes.status === "fulfilled" && supRes.value.ok) {
        const supJson = (await supRes.value.json()) as Record<string, unknown>;
        const sups = extractList<Supplier>(supJson, "suppliers");
        setSuppliersList(sups);

        const urlSupplierId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("supplier_id")
            : null;

        setFormSupplierId((prev) => {
          if (urlSupplierId && sups.some((s) => String(s.id) === urlSupplierId)) {
            return prev || urlSupplierId;
          }
          if (prev && sups.some((s) => String(s.id) === prev)) return prev;
          return sups.length > 0 ? String(sups[0].id) : "";
        });
      } else {
        errors.push("الموردين");
      }

      if (safesRes.status === "fulfilled" && safesRes.value.ok) {
        const safesJson = (await safesRes.value.json()) as Record<string, unknown>;
        const safes = extractList<SafeOption>(safesJson, "safes");
        setSafesList(safes);
        setFormSafeId((prev) => {
          if (prev && safes.some((s) => String(s.id) === prev)) return prev;
          return safes.length > 0 ? String(safes[0].id) : "";
        });
      } else {
        errors.push("الخزائن");
      }

      if (errors.length > 0) {
        setLookupError(`تعذر تحديث بيانات: ${errors.join("، ")}. يرجى إعادة المحاولة.`);
      } else {
        setLookupError(null);
        setLastLookupAt(Date.now());
      }
    } catch (err) {
      console.error("Error loading suppliers/safes:", err);
      setLookupError("حدث خطأ أثناء تحميل بيانات الموردين والخزائن.");
    } finally {
      setIsRefreshingLookups(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPayments();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchPayments]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchFormLookups(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchFormLookups]);

  // Keep safe and supplier balances fresh when switching back from POS or another tab
  useEffect(() => {
    const handleFocus = () => {
      void fetchFormLookups(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchFormLookups(false);
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchFormLookups]);

  const openDisburseModal = () => {
    setSubmitError(null);
    setPageSuccess(null);
    setIsDisburseModalOpen(true);
    void fetchFormLookups(true);
  };

  const selectedSupplier = useMemo(
    () => suppliersList.find((s) => String(s.id) === formSupplierId) ?? null,
    [suppliersList, formSupplierId]
  );
  const supplierOptions = useMemo<SearchableSelectOption[]>(
    () =>
      suppliersList.map((sup) => {
        const balance = Number(sup.current_balance ?? 0);
        const subtitleParts = [sup.code, sup.phone].filter(Boolean);
        return {
          value: String(sup.id),
          label: sup.name,
          subtitle: subtitleParts.length > 0 ? subtitleParts.join(" • ") : undefined,
          meta: `${formatArNumber(balance)} ${currencySymbol}`,
          metaTone: balance > 0 ? "danger" : "primary",
          searchText: [sup.code, sup.phone, sup.address].filter(Boolean).join(" "),
        };
      }),
    [suppliersList, currencySymbol]
  );
  const selectedSafe = useMemo(
    () => safesList.find((s) => String(s.id) === formSafeId) ?? null,
    [safesList, formSafeId]
  );
  const amountNum = useMemo(() => Number(normalizeDigits(formAmount)) || 0, [formAmount]);
  const isSafeBalanceInsufficient =
    amountNum > 0 &&
    selectedSafe != null &&
    !selectedSafe.allow_overdraft &&
    Number(selectedSafe.current_balance) < amountNum;

  const filtered = useMemo(() => {
    const q = normalizeDigits(search).trim().toLowerCase();
    return payments.filter((p) => {
      const matchesSearch =
        !q ||
        (p.payment_number ?? "").toLowerCase().includes(q) ||
        (p.supplier?.name ?? "").toLowerCase().includes(q) ||
        (p.reference_number ?? "").toLowerCase().includes(q);

      const matchesMethod = methodFilter === "all" || p.payment_method === methodFilter;

      return matchesSearch && matchesMethod;
    });
  }, [payments, search, methodFilter]);

  const totalDisbursed = payments.reduce((sum, p) => sum + Number(p.amount), 0);

  const handleDisburse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSupplierId || !formSafeId || amountNum <= 0) {
      setSubmitError("يرجى اختيار المورد والخزينة وإدخال مبلغ صحيح أكبر من صفر.");
      return;
    }
    if (isSafeBalanceInsufficient && selectedSafe) {
      setSubmitError(
        `رصيد الخزينة [${selectedSafe.name_ar || selectedSafe.name}] غير كافٍ لصرف المبلغ. الرصيد الحالي: ${formatMoneyLtr(
          Number(selectedSafe.current_balance),
          currencySymbol
        )}`
      );
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const today = getLocalIsoDate();
      const res = await authFetch("/api/purchases/payments", {
        method: "POST",
        body: JSON.stringify({
          supplier_id: Number(formSupplierId),
          safe_id: Number(formSafeId),
          amount: Number(amountNum.toFixed(2)),
          payment_method: formMethod,
          payment_date: today,
          reference_number: formRefNumber.trim() || null,
          notes: formNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") {
        setSubmitError(json.message || "تعذر تسجيل سند الصرف. تأكد من كفاية رصيد الخزينة.");
        void fetchFormLookups(true);
        return;
      }

      const created = normalizePayment(json.data as SupplierPayment);
      setIsDisburseModalOpen(false);
      setFormAmount("");
      setFormRefNumber("");
      setFormNotes("");
      setPageSuccess(
        json.message || `تم صرف السند رقم ${created.payment_number} وتحديث أرصدة الخزينة والمورد بنجاح.`
      );
      setReceiptPayment(created);
      await Promise.all([fetchPayments(), fetchFormLookups(true)]);
    } catch {
      setSubmitError("حدث خطأ في الاتصال بالخادم أثناء صرف الدفعة.");
    } finally {
      setIsSubmitting(false);
    }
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
            <Wallet className="w-5 h-5 text-primary" />
            <span>سندات صرف نقدية ومدفوعات الموردين</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            صرف دفعات نقدية وبنكية من الخزائن والخصم المباشر من مديونية الموردين مع إيصالات رسمية
          </p>
        </div>

        <button
          onClick={openDisburseModal}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>صرف دفعة نقدية جديدة لمورد</span>
        </button>
      </div>

      {lookupError && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-700 rounded-2xl text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{lookupError}</span>
          </div>
          <button
            type="button"
            disabled={isRefreshingLookups}
            onClick={() => void fetchFormLookups(true)}
            className="inline-flex items-center gap-1.5 bg-white border border-rose-300 text-rose-700 px-3 py-1.5 rounded-xl font-bold hover:bg-rose-50 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingLookups ? "animate-spin" : ""}`} />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {pageSuccess && (
        <div className="p-4 bg-[#22C55E]/10 border border-[#22C55E]/30 text-primary rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pageSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageSuccess(null)}
            aria-label="إغلاق الرسالة"
            className="p-1 hover:bg-[#22C55E]/15 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">إجمالي المدفوعات المنصرفة</span>
            <div className="text-2xl font-black text-primary">
              {formatArNumber(totalDisbursed)} <span className="text-xs font-normal">{currencySymbol}</span>
            </div>
            <span className="text-[11px] text-text-muted block mt-1">عبر كافة الخزائن والحسابات</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#22C55E]/10 text-primary flex items-center justify-center">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">عدد سندات الصرف</span>
            <div className="text-2xl font-black text-foreground">
              {formatArNumber(payments.length)} <span className="text-xs font-normal">سند</span>
            </div>
            <span className="text-[11px] text-primary font-bold block mt-1">موثقة ومرحلة بالدفاتر</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <FileCheck2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-text-muted block mb-1">الخزائن النشطة للسداد</span>
            <div className="text-2xl font-black text-foreground">
              {formatArNumber(safesList.length)} <span className="text-xs font-normal">خزائن / حسابات</span>
            </div>
            <span className="text-[11px] text-text-muted block mt-1">
              {lastLookupAt ? `آخر تحديث للأرصدة: ${formatClockTime(lastLookupAt)}` : "متاحة لصرف دفعات الموردين"}
            </span>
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
            <option value="card">بطاقة دفع</option>
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs text-text-muted font-bold">
          <span>المعروض: {formatArNumber(filtered.length)} سند صرف</span>
          <button
            type="button"
            disabled={isRefreshingLookups}
            onClick={() => void Promise.all([fetchPayments(), fetchFormLookups(true)])}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-accent/30 px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-accent/60 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshingLookups ? "animate-spin" : ""}`} />
            <span>تحديث الأرصدة</span>
          </button>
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
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-text-muted font-bold">
                    جاري تحميل المدفوعات...
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map((pay) => (
                  <tr key={pay.id} className="hover:bg-accent/20 transition-colors">
                    <td className="py-3.5 px-4 font-black text-foreground">{pay.payment_number}</td>
                    <td className="py-3.5 px-4 text-text-muted font-mono">{formatArDate(pay.payment_date)}</td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      <Link href={`/admin/suppliers/${pay.supplier_id}`} className="hover:text-primary">
                        {pay.supplier?.name}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-primary font-bold">{pay.safe?.name}</td>
                    <td className="py-3.5 px-4 font-black text-sm text-foreground">
                      {formatArNumber(Number(pay.amount))} {currencySymbol}
                    </td>
                    <td className="py-3.5 px-4">
                      {pay.payment_method === "cash" && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#22C55E]/10 text-primary">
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
                      {pay.payment_method === "card" && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">
                          بطاقة دفع
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-text-muted font-mono">{pay.reference_number ?? "-"}</td>
                    <td className="py-3.5 px-4 text-text-muted">{pay.creator?.name ?? "مسؤول الخزينة"}</td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setReceiptPayment(pay)}
                        className="inline-flex items-center gap-1 bg-accent hover:bg-accent/80 text-foreground px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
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
                    <p className="font-bold">
                      {payments.length === 0 ? "لا توجد مدفوعات موردين مسجلة" : "لا توجد سندات صرف مطابقة للبحث"}
                    </p>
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
                <div className="w-10 h-10 rounded-xl bg-[#22C55E]/10 text-primary flex items-center justify-center font-bold">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-foreground">صرف دفعة نقدية لمورد</h3>
                  <p className="text-xs text-text-muted">خصم نقدية من الخزينة وتخفيض مديونية المورد الدائنة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDisburseModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground hover:bg-accent rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisburse} className="p-6 overflow-y-auto space-y-4 text-xs">
              {submitError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-foreground">المورد المصروف له *</label>
                  {lastLookupAt && (
                    <span className="text-[10px] text-text-muted tabular-nums" dir="ltr">
                      تحديث: {formatClockTime(lastLookupAt)}
                    </span>
                  )}
                </div>
                <SearchableSelect
                  value={formSupplierId}
                  options={supplierOptions}
                  onChange={(nextId) => {
                    setFormSupplierId(nextId);
                    setSubmitError(null);
                  }}
                  ariaLabel="المورد المصروف له"
                  placeholder="-- اختر المورد --"
                  searchPlaceholder="ابحث باسم المورد أو الكود أو الهاتف..."
                  emptyLabel="لا يوجد موردون مسجلون"
                  buttonClassName="bg-accent/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-foreground">الخزينة المسدد منها *</label>
                    <button
                      type="button"
                      disabled={isRefreshingLookups}
                      onClick={() => void fetchFormLookups(true)}
                      className="inline-flex items-center gap-1 text-[10px] text-primary font-bold hover:underline cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRefreshingLookups ? "animate-spin" : ""}`} />
                      <span>تحديث</span>
                    </button>
                  </div>
                  <select
                    value={formSafeId}
                    onChange={(e) => {
                      setFormSafeId(e.target.value);
                      setSubmitError(null);
                    }}
                    required
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    {safesList.length === 0 ? (
                      <option value="">
                        {isRefreshingLookups ? "جاري تحميل الخزائن..." : "لا توجد خزائن متاحة"}
                      </option>
                    ) : (
                      safesList.map((safe) => (
                        <option key={safe.id} value={String(safe.id)}>
                          {safe.name_ar || safe.name} (رصيد: {formatArNumber(Number(safe.current_balance))} {currencySymbol})
                        </option>
                      ))
                    )}
                  </select>
                  {selectedSafe && (
                    <div className="flex items-center justify-between text-[11px] mt-1 px-0.5 text-text-muted">
                      <span>الرصيد المتاح:</span>
                      <span
                        dir="ltr"
                        className={`font-bold tabular-nums ${
                          isSafeBalanceInsufficient ? "text-rose-600" : "text-primary"
                        }`}
                      >
                        {formatMoneyLtr(Number(selectedSafe.current_balance), currencySymbol)}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">طريقة الصرف *</label>
                  <select
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value as SupplierPaymentMethod)}
                    className="w-full bg-accent/40 border border-border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                  >
                    <option value="cash">نقداً من الخزينة</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="check">شيك بنكي</option>
                    <option value="card">بطاقة دفع</option>
                  </select>
                </div>
              </div>

              {isSafeBalanceInsufficient && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 text-[11px] font-bold flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    المبلغ المطلوب يتجاوز رصيد الخزينة المحددة. اختر خزينة أخرى أو حدّث الأرصدة إذا تم إيداع مبلغ جديد.
                  </span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-foreground">المبلغ المنصرف ({currencySymbol}) *</label>
                  {selectedSupplier && Number(selectedSupplier.current_balance) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormAmount(String(Number(selectedSupplier.current_balance)));
                        setSubmitError(null);
                      }}
                      className="text-[11px] text-primary font-bold hover:underline cursor-pointer"
                    >
                      سداد كامل المديونية ({formatArNumber(Number(selectedSupplier.current_balance))} {currencySymbol})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  dir="ltr"
                  lang="en"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  onFocus={(e) => e.currentTarget.select()}
                  onWheel={blurOnWheel}
                  value={formAmount}
                  onChange={(e) => {
                    setFormAmount(e.target.value);
                    setSubmitError(null);
                  }}
                  placeholder="0.00"
                  className={`w-full bg-accent/40 border rounded-xl px-3 py-2 text-base font-black tabular-nums focus:outline-none ${
                    isSafeBalanceInsufficient
                      ? "border-rose-500 text-rose-600"
                      : "border-border text-primary focus:border-primary"
                  }`}
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">الرقم المرجعي / رقم الشيك أو الإشعار</label>
                <input
                  type="text"
                  value={formRefNumber}
                  onChange={(e) => setFormRefNumber(e.target.value)}
                  placeholder="مثال: CHK-9901 أو رقم التحويل..."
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
                  className="bg-accent hover:bg-accent/80 text-foreground px-4 py-2 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    suppliersList.length === 0 ||
                    safesList.length === 0 ||
                    amountNum <= 0 ||
                    isSafeBalanceInsufficient
                  }
                  className="bg-primary text-white px-5 py-2 rounded-xl font-bold hover:bg-[#0A3A2C] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? "جاري الصرف..." : "تأكيد وصرف السند"}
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
                  بتاريخ: {formatArDate(receiptPayment.payment_date)}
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
                  <span className="font-black text-base text-primary">
                    {formatArNumber(Number(receiptPayment.amount))} {currencySymbol}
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
                      : receiptPayment.payment_method === "card"
                      ? "بطاقة دفع"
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
                    {formatArNumber(Number(receiptPayment.supplier?.current_balance ?? 0))} {currencySymbol}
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
                className="flex items-center gap-1.5 bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#0A3A2C] transition-all"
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
