"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import {
  ArrowRightLeft,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  X,
  Truck,
  ArrowDownLeft,
  Check,
  AlertCircle,
  RefreshCw,
  Trash2,
  Loader2,
  Printer,
  RotateCcw,
} from "lucide-react";
import { TransferSlipModal } from "@/components/inventory/TransferSlipModal";
import type { Warehouse, WarehouseTransfer } from "@/lib/domain-types";

type TransferSummary = {
  total_transfers: number;
  pending_count: number;
  approved_count: number;
  received_count: number;
  rejected_count: number;
  total_received_units: number;
};

type ProductOption = {
  id: number;
  name: string;
  barcode?: string | null;
  sku?: string | null;
  unit?: string | null;
  available_stock?: number;
};

type DraftLine = {
  product_id: number;
  name: string;
  barcode?: string | null;
  unit: string;
  available_stock: number;
  quantity: string;
};

const EMPTY_SUMMARY: TransferSummary = {
  total_transfers: 0,
  pending_count: 0,
  approved_count: 0,
  received_count: 0,
  rejected_count: 0,
  total_received_units: 0,
};

const getFromWarehouse = (tr: WarehouseTransfer | null | undefined) =>
  tr?.from_warehouse ?? tr?.fromWarehouse;

const getToWarehouse = (tr: WarehouseTransfer | null | undefined) =>
  tr?.to_warehouse ?? tr?.toWarehouse;

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  received: {
    label: "تم الاستلام",
    cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70",
  },
  approved: {
    label: "معتمد للشحن",
    cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70",
  },
  pending: {
    label: "قيد المراجعة",
    cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70",
  },
  rejected: {
    label: "مرفوض",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70",
  },
};

export default function TransfersPage() {
  const [transfers, setTransfers] = useState<WarehouseTransfer[]>([]);
  const [summary, setSummary] = useState<TransferSummary>(EMPTY_SUMMARY);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");

  // Modals
  const [selectedTransfer, setSelectedTransfer] = useState<WarehouseTransfer | null>(null);
  const [printTransfer, setPrintTransfer] = useState<WarehouseTransfer | null>(null);
  const [isNewTransferOpen, setIsNewTransferOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<WarehouseTransfer | null>(null);
  const [receiveDraft, setReceiveDraft] = useState<Record<number, string>>({});
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<WarehouseTransfer | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Create Transfer Form
  const [newFromWarehouse, setNewFromWarehouse] = useState("");
  const [newToWarehouse, setNewToWarehouse] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [autoComplete, setAutoComplete] = useState(false);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [productQuery, setProductQuery] = useState("");
  const [productResults, setProductResults] = useState<ProductOption[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Action feedback
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchDidMountRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeWarehouses = warehouses.filter((w) => !w.status || w.status === "active");

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedbackMsg(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Read ?warehouse_id= once on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const wh = new URLSearchParams(window.location.search).get("warehouse_id");
    if (wh && /^\d+$/.test(wh)) {
      setWarehouseFilter(wh);
    }
  }, []);

  // Debounce search input
  useEffect(() => {
    if (!searchDidMountRef.current) {
      searchDidMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Escape close handler for active modals
  useEffect(() => {
    const anyOpen =
      Boolean(selectedTransfer) || isNewTransferOpen || Boolean(receiveTarget) || Boolean(rejectTarget);
    if (!anyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isSubmitting) return;
      if (rejectTarget) setRejectTarget(null);
      else if (receiveTarget) setReceiveTarget(null);
      else if (isNewTransferOpen) setIsNewTransferOpen(false);
      else if (selectedTransfer) setSelectedTransfer(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedTransfer, isNewTransferOpen, receiveTarget, rejectTarget, isSubmitting]);

  // Fetch warehouses once on mount (fixes redundant refetching on dropdown change)
  const fetchWarehouses = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() });
      const whJson = await res.json().catch(() => null);
      if (res.ok && whJson?.status === "success" && Array.isArray(whJson.data)) {
        const list = whJson.data as Warehouse[];
        setWarehouses(list);
      }
    } catch {
      // non-blocking
    }
  }, []);

  const fetchTransfers = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const qs = params.toString();
      const res = await fetch(`${API_BASE}/inventory/transfers${qs ? `?${qs}` : ""}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل قائمة التحويلات المخزنية");
      }
      setTransfers(Array.isArray(json?.data) ? (json.data as WarehouseTransfer[]) : []);
      if (json?.summary) {
        setSummary({
          total_transfers: Number(json.summary.total_transfers ?? 0),
          pending_count: Number(json.summary.pending_count ?? 0),
          approved_count: Number(json.summary.approved_count ?? 0),
          received_count: Number(json.summary.received_count ?? 0),
          rejected_count: Number(json.summary.rejected_count ?? 0),
          total_received_units: Number(json.summary.total_received_units ?? 0),
        });
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setTransfers([]);
      setLoadError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل التحويلات");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [statusFilter, warehouseFilter, debouncedSearch]);

  useEffect(() => {
    void fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    void fetchTransfers();
    return () => abortRef.current?.abort();
  }, [fetchTransfers]);

  // Debounced server-side product search scoped to source warehouse
  useEffect(() => {
    if (!isNewTransferOpen || !newFromWarehouse) {
      setProductResults([]);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setProductsLoading(true);
      setProductsError(null);
      try {
        const params = new URLSearchParams({
          limit: "20",
          warehouse_id: newFromWarehouse,
        });
        if (productQuery.trim()) params.set("q", productQuery.trim());
        const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر البحث عن الأصناف");
        }
        setProductResults(Array.isArray(json?.data) ? (json.data as ProductOption[]) : []);
      } catch (err: unknown) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
        setProductResults([]);
        setProductsError(err instanceof Error ? err.message : "تعذر تحميل أصناف المخزن");
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [isNewTransferOpen, newFromWarehouse, productQuery]);

  const openNewTransferModal = () => {
    setModalError(null);
    setProductsError(null);
    setProductQuery("");
    setDraftLines([]);
    setNewNotes("");
    setAutoComplete(false);
    const preferredFrom =
      warehouseFilter !== "all" && activeWarehouses.some((w) => String(w.id) === warehouseFilter)
        ? warehouseFilter
        : activeWarehouses[0]
        ? String(activeWarehouses[0].id)
        : "";
    const preferredTo = activeWarehouses.find((w) => String(w.id) !== preferredFrom);
    setNewFromWarehouse(preferredFrom);
    setNewToWarehouse(preferredTo ? String(preferredTo.id) : "");
    setIsNewTransferOpen(true);
  };

  const handleSwapWarehouses = () => {
    if (!newFromWarehouse && !newToWarehouse) return;
    setNewFromWarehouse(newToWarehouse);
    setNewToWarehouse(newFromWarehouse);
    setDraftLines([]);
    setModalError(null);
  };

  const addDraftLine = (prod: ProductOption) => {
    if (draftLines.some((l) => l.product_id === prod.id)) {
      setDraftLines((prev) =>
        prev.map((l) =>
          l.product_id === prod.id
            ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) }
            : l
        )
      );
      return;
    }
    setDraftLines((prev) => [
      ...prev,
      {
        product_id: prod.id,
        name: prod.name,
        barcode: prod.barcode,
        unit: prod.unit || "وحدة",
        available_stock: Number(prod.available_stock ?? 0),
        quantity: "1",
      },
    ]);
  };

  const handleApprove = async (tr: WarehouseTransfer) => {
    setErrorMsg(null);
    setBusyId(tr.id);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers/${tr.id}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر اعتماد التحويل");
      }
      if (selectedTransfer?.id === tr.id && json?.data) {
        setSelectedTransfer(json.data as WarehouseTransfer);
      }
      showFeedback(json?.message || "تم اعتماد التحويل بنجاح");
      await fetchTransfers();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء اعتماد التحويل");
    } finally {
      setBusyId(null);
    }
  };

  const openReceiveModal = (tr: WarehouseTransfer) => {
    setReceiveError(null);
    const initial: Record<number, string> = {};
    for (const item of tr.items || []) {
      initial[item.id] = String(item.quantity);
    }
    setReceiveDraft(initial);
    setReceiveTarget(tr);
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setReceiveError(null);

    const payloadItems: Array<{ item_id: number; received_quantity: number }> = [];
    for (const item of receiveTarget.items || []) {
      const raw = receiveDraft[item.id] ?? "";
      const qty = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(qty) || qty < 0) {
        setReceiveError(`يرجى إدخال كمية مستلمة صالحة (0 أو أكبر) للصنف «${item.product?.name || item.id}».`);
        return;
      }
      if (qty > Number(item.quantity) + 0.0001) {
        setReceiveError(
          `الكمية المستلمة للصنف «${item.product?.name || item.id}» لا يمكن أن تتجاوز الكمية المطلوبة (${formatArNumber(item.quantity)}).`
        );
        return;
      }
      payloadItems.push({ item_id: item.id, received_quantity: qty });
    }

    setIsSubmitting(true);
    setBusyId(receiveTarget.id);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers/${receiveTarget.id}/receive`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ items: payloadItems }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تأكيد استلام التحويل");
      }
      if (selectedTransfer?.id === receiveTarget.id && json?.data) {
        setSelectedTransfer(json.data as WarehouseTransfer);
      }
      setReceiveTarget(null);
      showFeedback(json?.message || "تم استلام التحويل وترحيل الأرصدة بنجاح");
      await fetchTransfers();
    } catch (err: unknown) {
      setReceiveError(err instanceof Error ? err.message : "حدث خطأ أثناء تأكيد الاستلام");
    } finally {
      setIsSubmitting(false);
      setBusyId(null);
    }
  };

  const openRejectModal = (tr: WarehouseTransfer) => {
    setRejectError(null);
    setRejectReason("");
    setRejectTarget(tr);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setRejectError(null);
    setIsSubmitting(true);
    setBusyId(rejectTarget.id);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason: rejectReason.trim() || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر رفض طلب التحويل");
      }
      if (selectedTransfer?.id === rejectTarget.id && json?.data) {
        setSelectedTransfer(json.data as WarehouseTransfer);
      }
      setRejectTarget(null);
      showFeedback(json?.message || "تم رفض التحويل وإلغاء حجز الرصيد بنجاح");
      await fetchTransfers();
    } catch (err: unknown) {
      setRejectError(err instanceof Error ? err.message : "حدث خطأ أثناء رفض التحويل");
    } finally {
      setIsSubmitting(false);
      setBusyId(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!newFromWarehouse || !newToWarehouse) {
      setModalError("يرجى اختيار المستودع المصدر والمستودع الوجهة.");
      return;
    }
    if (newFromWarehouse === newToWarehouse) {
      setModalError("لا يمكن التحويل من وإلى نفس المستودع.");
      return;
    }
    if (draftLines.length === 0) {
      setModalError("يرجى إضافة صنف واحد على الأقل إلى إذن التحويل.");
      return;
    }

    const itemsPayload: Array<{ product_id: number; quantity: number }> = [];
    for (const line of draftLines) {
      const qty = Number(line.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setModalError(`يرجى إدخال كمية صالحة أكبر من صفر للصنف «${line.name}».`);
        return;
      }
      if (qty > line.available_stock + 0.0001) {
        setModalError(
          `الكمية المطلوبة للصنف «${line.name}» (${formatArNumber(qty)}) تتجاوز المتاح بالمصدر (${formatArNumber(line.available_stock)} ${line.unit}).`
        );
        return;
      }
      itemsPayload.push({ product_id: line.product_id, quantity: qty });
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_warehouse_id: Number(newFromWarehouse),
          to_warehouse_id: Number(newToWarehouse),
          notes: newNotes.trim() || undefined,
          auto_complete: autoComplete,
          items: itemsPayload,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إنشاء طلب التحويل");
      }

      setIsNewTransferOpen(false);
      setNewNotes("");
      setDraftLines([]);
      showFeedback(json?.message || "تم إنشاء إذن التحويل بنجاح");
      await fetchTransfers();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "حدث خطأ أثناء إنشاء التحويل");
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasFilters = Boolean(debouncedSearch) || statusFilter !== "all" || warehouseFilter !== "all";
  const isPartialReceive =
    receiveTarget?.items?.some((it) => {
      const v = Number(receiveDraft[it.id] ?? it.quantity);
      return Number.isFinite(v) && v + 0.0001 < Number(it.quantity);
    }) ?? false;

  return (
    <div className="space-y-5">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <Link href="/admin/inventory" className="hover:text-[#0F4C3A] dark:hover:text-emerald-300 transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-slate-900 dark:text-slate-100 font-bold">التحويلات بين الفروع والمستودعات</span>
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
            <span>التحويلات المخزنية ومتابعة حركة الشحن</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            إصدار أذونات تحويل متعددة الأصناف، دورة الاعتماد (طلب ← موافقة ← استلام جزئي أو كامل)، والتحويل الفوري
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#164233] transition-colors border border-slate-200 dark:border-slate-700"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>المؤشرات</span>
          </Link>
          <button
            type="button"
            onClick={() => void fetchTransfers()}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#164233] transition-colors border border-slate-200 dark:border-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={openNewTransferModal}
            className="flex items-center gap-2 bg-[#0F4C3A] dark:bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إنشاء إذن تحويل جديد</span>
          </button>
        </div>
      </div>

      {/* Feedback & Error Banners */}
      {feedbackMsg && (
        <div
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-[#0F4C3A] dark:text-emerald-200 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg(null)} aria-label="إغلاق الإشعار" className="hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {(errorMsg || loadError) && (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 px-4 py-3 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg || loadError}</span>
          </div>
          <div className="flex items-center gap-2">
            {loadError && (
              <button
                type="button"
                onClick={() => void fetchTransfers()}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
              >
                إعادة المحاولة
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setLoadError(null);
              }}
              aria-label="إغلاق الخطأ"
              className="hover:opacity-70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unfiltered Server-Side KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">إجمالي التحويلات</p>
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
              {isLoading ? <Skeleton className="h-7 w-12" /> : formatArNumber(summary.total_transfers)}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.rejected_count > 0 ? `منها ${formatArNumber(summary.rejected_count)} مرفوض` : "إذن مسجل بالنظام"}
            </span>
          </div>
          <div className="p-3 bg-[#0F4C3A]/10 dark:bg-emerald-950/60 text-[#0F4C3A] dark:text-emerald-300 rounded-xl">
            <ArrowRightLeft className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">بانتظار الموافقة</p>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {isLoading ? <Skeleton className="h-7 w-12" /> : formatArNumber(summary.pending_count)}
            </div>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">كميات محجوزة بالمصدر</span>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">معتمدة وقيد النقل</p>
            <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
              {isLoading ? <Skeleton className="h-7 w-12" /> : formatArNumber(summary.approved_count)}
            </div>
            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">جاهزة للتفريغ والاستلام</span>
          </div>
          <div className="p-3 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded-xl">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">مكتملة ومستلمة</p>
            <div className="text-2xl font-black text-[#0F4C3A] dark:text-emerald-300 mt-1 tabular-nums">
              {isLoading ? <Skeleton className="h-7 w-12" /> : formatArNumber(summary.received_count)}
            </div>
            <span className="text-[11px] text-[#0F4C3A] dark:text-emerald-400 font-semibold tabular-nums">
              {formatArNumber(summary.total_received_units)} وحدة مستلمة
            </span>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-[#0F4C3A] dark:text-emerald-300 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col gap-3 bg-white dark:bg-[#0e261d] p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="بحث برقم التحويل، المخزن، الصنف، أو الباركود..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-8 pr-9 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setSearchInput("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="تصفية حسب المستودع"
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="sm:w-56 px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
          >
            <option value="all">كل المستودعات (مصدر أو وجهة)</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={String(wh.id)}>
                {wh.code} | {wh.name}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setStatusFilter("all");
                setWarehouseFilter("all");
              }}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#133327]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>مسح</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100 dark:border-slate-800">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs text-slate-500 dark:text-slate-400">الحالة:</span>
          {[
            { id: "all", label: "الكل" },
            { id: "pending", label: "قيد الانتظار" },
            { id: "approved", label: "معتمد" },
            { id: "received", label: "مستلم" },
            { id: "rejected", label: "مرفوض" },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === st.id
                  ? "bg-[#0F4C3A] dark:bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-[#133327] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#164233]"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Transfers Table */}
      <div className="bg-white dark:bg-[#0e261d] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs min-w-[880px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-[#133327]/80 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/80">
                <th className="py-3 px-4 font-bold">رقم الإذن</th>
                <th className="py-3 px-4 font-bold">من مستودع (المصدر)</th>
                <th className="py-3 px-4 font-bold">إلى مستودع (الوجهة)</th>
                <th className="py-3 px-4 font-bold">الأصناف والكميات</th>
                <th className="py-3 px-4 font-bold">تاريخ الطلب</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-3 px-4">
                      <Skeleton className="h-5 w-full rounded-md" />
                    </td>
                  </tr>
                ))
              ) : transfers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <ArrowRightLeft className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                    <p className="font-bold text-slate-700 dark:text-slate-200">
                      {hasFilters ? "لا توجد تحويلات تطابق الفلاتر الحالية" : "لا توجد تحويلات مخزنية مسجلة"}
                    </p>
                  </td>
                </tr>
              ) : (
                transfers.map((tr) => {
                  const badge = STATUS_BADGE[tr.status] || STATUS_BADGE.pending;
                  const rowBusy = busyId === tr.id;
                  const totalQty = tr.items?.reduce((acc, curr) => acc + Number(curr.quantity || 0), 0) ?? 0;
                  return (
                    <tr key={tr.id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/40 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100" dir="ltr">
                          {tr.transfer_number}
                        </span>
                        {tr.notes && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">{tr.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 dark:text-slate-100">{getFromWarehouse(tr)?.name || "—"}</span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          {getFromWarehouse(tr)?.code || "—"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 dark:text-slate-100">{getToWarehouse(tr)?.name || "—"}</span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          {getToWarehouse(tr)?.code || "—"}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="font-black text-[#0F4C3A] dark:text-emerald-300">
                          {formatArNumber(totalQty)} وحدة
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          ({formatArNumber(tr.items?.length ?? 0)} صنف)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{formatArDate(tr.created_at)}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex text-[10px] font-black px-2.5 py-1 rounded-full border whitespace-nowrap ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedTransfer(tr)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#133327] rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                            title="تفاصيل الإذن"
                            aria-label={`تفاصيل الإذن ${tr.transfer_number}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setPrintTransfer(tr)}
                            className="p-1.5 hover:bg-emerald-50 dark:hover:bg-[#133327] rounded-lg text-[#0F4C3A] dark:text-emerald-400 transition-colors"
                            title="طباعة إذن التحويل / PDF"
                            aria-label={`طباعة الإذن ${tr.transfer_number}`}
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {tr.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => void handleApprove(tr)}
                                className="flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                              >
                                {rowBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                <span>موافقة</span>
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => openRejectModal(tr)}
                                className="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            </>
                          )}

                          {tr.status === "approved" && (
                            <>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => openReceiveModal(tr)}
                                className="flex items-center gap-1 bg-[#0F4C3A] dark:bg-emerald-600 text-white hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 px-3 py-1 rounded-lg text-[11px] font-bold shadow-xs transition-colors disabled:opacity-50"
                              >
                                {rowBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowDownLeft className="w-3.5 h-3.5" />}
                                <span>استلام وترحيل</span>
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => openRejectModal(tr)}
                                className="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                                title="رفض الإذن المعتمد وإلغاء الحجز"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Details Modal */}
      {selectedTransfer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedTransfer(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-details-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6 max-h-[90dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <div>
                <h3 id="transfer-details-title" className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                  <span>
                    تفاصيل إذن التحويل: <span className="font-mono" dir="ltr">{selectedTransfer.transfer_number}</span>
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  من <strong className="text-slate-900 dark:text-slate-100">{getFromWarehouse(selectedTransfer)?.name || "—"}</strong> إلى{" "}
                  <strong className="text-slate-900 dark:text-slate-100">{getToWarehouse(selectedTransfer)?.name || "—"}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintTransfer(selectedTransfer)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#133327] px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#194232] transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الإذن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTransfer(null)}
                  aria-label="إغلاق تفاصيل التحويل"
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#133327]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-[#133327]/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">الحالة الحالية:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {STATUS_BADGE[selectedTransfer.status]?.label || selectedTransfer.status}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">منشئ الطلب:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{selectedTransfer.creator?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">المعتمد / المستلم:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {selectedTransfer.receiver?.name || selectedTransfer.approver?.name || "—"}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-2">
                  قائمة الأصناف المحولة ({formatArNumber(selectedTransfer.items?.length ?? 0)}):
                </h4>
                <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-x-auto">
                  <table className="w-full text-right text-xs min-w-[520px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-[#133327] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                        <th className="py-2 px-3 font-bold">الصنف</th>
                        <th className="py-2 px-3 font-bold">الباركود</th>
                        <th className="py-2 px-3 font-bold text-center">المطلوبة</th>
                        <th className="py-2 px-3 font-bold text-center">المستلمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {selectedTransfer.items?.map((it) => {
                        const reqQty = Number(it.quantity);
                        const recQty = Number(it.received_quantity ?? reqQty);
                        const isShort = selectedTransfer.status === "received" && recQty + 0.0001 < reqQty;
                        return (
                          <tr key={it.id}>
                            <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">{it.product?.name || "—"}</td>
                            <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                              {it.product?.barcode || "—"}
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatArNumber(reqQty)} {it.product?.unit || "وحدة"}
                            </td>
                            <td className={`py-2 px-3 text-center font-black tabular-nums ${isShort ? "text-amber-600 dark:text-amber-400" : "text-[#0F4C3A] dark:text-emerald-300"}`}>
                              {selectedTransfer.status === "received"
                                ? `${formatArNumber(recQty)} ${it.product?.unit || "وحدة"}${isShort ? " (جزئي)" : ""}`
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedTransfer.notes && (
                <div className="bg-slate-50 dark:bg-[#133327]/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/70 text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100 block mb-0.5">ملاحظات:</span>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{selectedTransfer.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2 mt-4">
              <button
                type="button"
                onClick={() => setSelectedTransfer(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                إغلاق
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {(selectedTransfer.status === "pending" || selectedTransfer.status === "approved") && (
                  <button
                    type="button"
                    disabled={busyId === selectedTransfer.id}
                    onClick={() => openRejectModal(selectedTransfer)}
                    className="bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    رفض الإذن
                  </button>
                )}
                {selectedTransfer.status === "pending" && (
                  <button
                    type="button"
                    disabled={busyId === selectedTransfer.id}
                    onClick={() => void handleApprove(selectedTransfer)}
                    className="bg-[#0F4C3A] dark:bg-emerald-600 hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    اعتماد التحويل الآن
                  </button>
                )}
                {selectedTransfer.status === "approved" && (
                  <button
                    type="button"
                    disabled={busyId === selectedTransfer.id}
                    onClick={() => openReceiveModal(selectedTransfer)}
                    className="bg-[#0F4C3A] dark:bg-emerald-600 text-white hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    استلام وترحيل (كلي / جزئي)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Item New Transfer Request Modal */}
      {isNewTransferOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setIsNewTransferOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-transfer-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6 max-h-[92dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <h3 id="new-transfer-title" className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                <span>إنشاء إذن تحويل بضاعة بين المخازن</span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsNewTransferOpen(false)}
                aria-label="إغلاق نافذة التحويل"
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#133327]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 overflow-y-auto flex-1">
              {modalError && (
                <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
                <div>
                  <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">المستودع المصدر (من) *</label>
                  <select
                    required
                    value={newFromWarehouse}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setNewFromWarehouse(nextFrom);
                      if (nextFrom === newToWarehouse) {
                        const alt = activeWarehouses.find((w) => String(w.id) !== nextFrom);
                        setNewToWarehouse(alt ? String(alt.id) : "");
                      }
                      setDraftLines([]);
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] text-slate-900 dark:text-slate-100"
                  >
                    {activeWarehouses.length === 0 ? (
                      <option value="">لا توجد مستودعات نشطة</option>
                    ) : (
                      activeWarehouses.map((wh) => (
                        <option key={wh.id} value={String(wh.id)}>
                          {wh.code} | {wh.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleSwapWarehouses}
                  title="تبديل المصدر والوجهة"
                  aria-label="تبديل المصدر والوجهة"
                  className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#164233] text-slate-600 dark:text-slate-300 flex items-center justify-center self-center sm:self-end"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                </button>

                <div>
                  <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">المستودع الوجهة (إلى) *</label>
                  <select
                    required
                    value={newToWarehouse}
                    onChange={(e) => setNewToWarehouse(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] text-slate-900 dark:text-slate-100"
                  >
                    {activeWarehouses.filter((w) => String(w.id) !== newFromWarehouse).length === 0 ? (
                      <option value="">لا توجد وجهة متاحة</option>
                    ) : (
                      activeWarehouses
                        .filter((w) => String(w.id) !== newFromWarehouse)
                        .map((wh) => (
                          <option key={wh.id} value={String(wh.id)}>
                            {wh.code} | {wh.name}
                          </option>
                        ))
                    )}
                  </select>
                </div>
              </div>

              {/* Product Search Picker */}
              <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl p-3 bg-slate-50/50 dark:bg-[#133327]/40 space-y-2.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  إضافة أصناف من المخزن المصدر
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو الباركود أو SKU..."
                    className="w-full pl-3 pr-9 py-2 text-xs bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C3A]"
                  />
                </div>
                {productsError && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{productsError}</p>
                )}
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0e261d]">
                  {productsLoading ? (
                    <p className="p-3 text-center text-[11px] text-slate-500 dark:text-slate-400">جاري البحث...</p>
                  ) : productResults.length === 0 ? (
                    <p className="p-3 text-center text-[11px] text-slate-500 dark:text-slate-400">لا توجد أصناف مطابقة.</p>
                  ) : (
                    productResults.map((p) => {
                      const avail = Number(p.available_stock ?? 0);
                      const alreadyAdded = draftLines.some((l) => l.product_id === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={avail <= 0}
                          onClick={() => addDraftLine(p)}
                          className="w-full text-right px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-[#133327]/70 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                              {alreadyAdded && <span className="mr-1.5 text-[10px] text-[#0F4C3A] dark:text-emerald-400">(مضاف)</span>}
                            </p>
                            {p.barcode && (
                              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                {p.barcode}
                              </p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-lg tabular-nums ${
                              avail > 0
                                ? "bg-emerald-50 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            متاح: {formatArNumber(avail)} {p.unit || "وحدة"}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Lines */}
              {draftLines.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-x-auto">
                  <table className="w-full text-right text-xs min-w-[440px]">
                    <thead className="bg-slate-50 dark:bg-[#133327] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2 px-3 font-bold">الصنف</th>
                        <th className="py-2 px-3 font-bold text-center">المتاح</th>
                        <th className="py-2 px-3 font-bold w-28">الكمية</th>
                        <th className="py-2 px-2 font-bold w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {draftLines.map((line) => (
                        <tr key={line.product_id}>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">{line.name}</td>
                          <td className="py-2 px-3 text-center text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatArNumber(line.available_stock)} {line.unit}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min="0.01"
                              max={line.available_stock}
                              step="any"
                              required
                              value={line.quantity}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.product_id === line.product_id ? { ...l, quantity: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              aria-label={`حذف ${line.name}`}
                              onClick={() => setDraftLines((prev) => prev.filter((l) => l.product_id !== line.product_id))}
                              className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">سبب التحويل أو ملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="سبب النقل، رقم لوحة الشاحنة، اسم السائق..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] text-slate-900 dark:text-slate-100"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoComplete}
                  onChange={(e) => setAutoComplete(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#0F4C3A]"
                />
                <span className="text-xs leading-relaxed">
                  <strong className="block text-[#0F4C3A] dark:text-emerald-300 font-black">
                    إنشاء واعتماد واستلام فوري
                  </strong>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    ينقل الأرصدة مباشرة بين المخزنين دون انتظار خطوات الموافقة والاستلام المنفصلة.
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsNewTransferOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || activeWarehouses.length < 2 || draftLines.length === 0}
                  className="bg-[#0F4C3A] dark:bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-xs hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 transition-colors disabled:opacity-50"
                >
                  {isSubmitting
                    ? "جاري الإرسال..."
                    : autoComplete
                    ? "تحويل واستلام فوري"
                    : "إرسال طلب التحويل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partial / Full Receive Modal */}
      {receiveTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setReceiveTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="receive-transfer-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6 max-h-[90dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <div>
                <h3 id="receive-transfer-title" className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ArrowDownLeft className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                  <span>تأكيد استلام الإذن <span className="font-mono" dir="ltr">{receiveTarget.transfer_number}</span></span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  أدخل الكمية المستلمة فعلياً لكل صنف (يمكنك الاستلام الجزئي وسيتم تحرير كامل الكمية المحجوزة)
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setReceiveTarget(null)}
                aria-label="إغلاق نافذة الاستلام"
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReceive} className="space-y-4 overflow-y-auto flex-1">
              {receiveError && (
                <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 px-3 py-2 rounded-xl text-xs font-bold">
                  {receiveError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const full: Record<number, string> = {};
                    for (const it of receiveTarget.items || []) full[it.id] = String(it.quantity);
                    setReceiveDraft(full);
                  }}
                  className="text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline"
                >
                  استلام كامل لجميع الأصناف
                </button>
              </div>

              <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-x-auto">
                <table className="w-full text-right text-xs min-w-[420px]">
                  <thead className="bg-slate-50 dark:bg-[#133327] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-bold">الصنف</th>
                      <th className="py-2 px-3 font-bold text-center">المطلوب</th>
                      <th className="py-2 px-3 font-bold w-32">المستلم فعلياً</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {receiveTarget.items?.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 px-3">
                          <p className="font-bold text-slate-900 dark:text-slate-100">{it.product?.name || "—"}</p>
                          {it.product?.barcode && (
                            <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                              {it.product.barcode}
                            </p>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatArNumber(it.quantity)} {it.product?.unit || "وحدة"}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="0"
                            max={Number(it.quantity)}
                            step="any"
                            required
                            value={receiveDraft[it.id] ?? ""}
                            onChange={(e) => setReceiveDraft((prev) => ({ ...prev, [it.id]: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isPartialReceive && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                  تنبيه: الكمية المستلمة أقل من المطلوبة في صنف واحد أو أكثر — سيتم تسجيله كاستلام جزئي وتبقى الفروقات في رصيد المخزن المصدر.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReceiveTarget(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-[#0F4C3A] dark:bg-emerald-600 text-white px-5 py-2 rounded-xl text-xs font-bold hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الترحيل..." : isPartialReceive ? "تأكيد الاستلام الجزئي" : "تأكيد الاستلام الكامل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Transfer Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setRejectTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-transfer-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <h3 id="reject-transfer-title" className="text-base font-black text-rose-700 dark:text-rose-400">
                رفض إذن التحويل <span className="font-mono" dir="ltr">{rejectTarget.transfer_number}</span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setRejectTarget(null)}
                aria-label="إغلاق نافذة الرفض"
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="space-y-4 text-xs">
              {rejectError && (
                <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 px-3 py-2 rounded-xl font-bold">
                  {rejectError}
                </div>
              )}

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                سيؤدي رفض هذا الإذن إلى تحرير جميع الكميات المحجوزة وإعادتها للرصيد المتاح في المخزن المصدر (
                <strong className="text-slate-900 dark:text-slate-100">{getFromWarehouse(rejectTarget)?.name || "—"}</strong>).
              </p>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">سبب الرفض (اختياري)</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="مثال: عدم توفر سيارة نقل، خطأ في الكميات..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 font-bold text-slate-600 dark:text-slate-300"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2 rounded-xl font-bold disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الرفض..." : "تأكيد الرفض"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TransferSlipModal
        transfer={printTransfer}
        open={Boolean(printTransfer)}
        onClose={() => setPrintTransfer(null)}
      />
    </div>
  );
}
