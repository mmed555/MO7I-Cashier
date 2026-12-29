"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import {
  FileCheck2,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  X,
  RotateCcw,
  Calculator,
  AlertCircle,
  AlertTriangle,
  Save,
  QrCode,
  Download,
  Printer,
  Camera,
  ScanLine,
  Wrench,
  Smartphone,
  Monitor,
  Ban,
  CheckCheck,
  Loader2,
  History,
  RefreshCw,
  Barcode,
} from "lucide-react";
import type {
  StockAudit,
  StockAuditItem,
  StockAuditScope,
  StockAuditUncountedPolicy,
  Warehouse,
} from "@/lib/domain-types";
import { StartAuditModal } from "@/components/inventory/StartAuditModal";
import { AuditQrModal } from "@/components/inventory/AuditQrModal";
import { QuickProductEditDrawer } from "@/components/inventory/QuickProductEditDrawer";
import { BarcodeLabelModal, type BarcodeLabelItem } from "@/components/inventory/BarcodeLabelModal";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";

type WorksheetFilter = "all" | "uncounted" | "matched" | "variance";

type AuditDraftEntry = {
  counted_quantity: number | null;
  notes?: string;
};

type AuditDraftPayload = {
  updatedAt: string;
  entries: Record<string, AuditDraftEntry>;
};

type AuditSummary = {
  total_audits: number;
  in_progress_count: number;
  completed_count: number;
  cancelled_count: number;
  net_variance_value: number;
};

const SCOPE_LABELS: Record<StockAuditScope | string, string> = {
  all: "كلي",
  category: "قسم",
  location_bin: "رف/ممر",
  manual: "باركود فقط",
  custom: "مخصص",
};

const EMPTY_SUMMARY: AuditSummary = {
  total_audits: 0,
  in_progress_count: 0,
  completed_count: 0,
  cancelled_count: 0,
  net_variance_value: 0,
};

function draftStorageKey(auditId: number): string {
  return `mo7i_audit_draft_${auditId}`;
}

function readDraft(auditId: number): AuditDraftPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(auditId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuditDraftPayload;
    if (!parsed || typeof parsed.entries !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveDraft(auditId: number, entries: Record<string, AuditDraftEntry>) {
  if (typeof window === "undefined") return;
  try {
    const keys = Object.keys(entries);
    if (keys.length === 0) {
      window.localStorage.removeItem(draftStorageKey(auditId));
      return;
    }
    const payload: AuditDraftPayload = {
      updatedAt: new Date().toISOString(),
      entries,
    };
    window.localStorage.setItem(draftStorageKey(auditId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function clearDraft(auditId: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(draftStorageKey(auditId));
  } catch {
    // Ignore
  }
}

export default function AuditsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();

  const [audits, setAudits] = useState<StockAudit[]>([]);
  const [summary, setSummary] = useState<AuditSummary>(EMPTY_SUMMARY);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters (server-backed)
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Active worksheet state
  const [selectedAudit, setSelectedAudit] = useState<StockAudit | null>(null);
  const [revealBlindCount, setRevealBlindCount] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [worksheetFilter, setWorksheetFilter] = useState<WorksheetFilter>("all");
  const [worksheetSearch, setWorksheetSearch] = useState("");
  const [worksheetError, setWorksheetError] = useState<string | null>(null);
  const [scanInput, setScanInput] = useState("");
  const [scanQty, setScanQty] = useState("1");
  const [isScanning, setIsScanning] = useState(false);
  const [dirtyEntries, setDirtyEntries] = useState<Record<string, AuditDraftEntry>>({});
  const [pendingDraft, setPendingDraft] = useState<AuditDraftPayload | null>(null);
  const [confirmCloseWorksheet, setConfirmCloseWorksheet] = useState(false);
  const [confirmMatchRemaining, setConfirmMatchRemaining] = useState(false);
  const [confirmRefreshWorksheet, setConfirmRefreshWorksheet] = useState(false);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Modals & drawers
  const [isStartAuditOpen, setIsStartAuditOpen] = useState(false);
  const [startModalError, setStartModalError] = useState<string | null>(null);
  const [qrAudit, setQrAudit] = useState<StockAudit | null>(null);
  const [barcodeItems, setBarcodeItems] = useState<BarcodeLabelItem[] | null>(null);
  const [editingItem, setEditingItem] = useState<StockAuditItem | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // Cancel modal state
  const [cancelTargetAudit, setCancelTargetAudit] = useState<StockAudit | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelModalError, setCancelModalError] = useState<string | null>(null);

  // Complete / Settle modal state
  const [completeTargetAudit, setCompleteTargetAudit] = useState<StockAudit | null>(null);
  const [uncountedPolicy, setUncountedPolicy] = useState<StockAuditUncountedPolicy>("skip");
  const [confirmZeroUncounted, setConfirmZeroUncounted] = useState(false);
  const [reconcileMode, setReconcileMode] = useState<"snapshot" | "delta">("snapshot");
  const [autoCreateWaste, setAutoCreateWaste] = useState(false);
  const [postAccounting, setPostAccounting] = useState(true);
  const [managerPassword, setManagerPassword] = useState("");
  const [completeModalError, setCompleteModalError] = useState<string | null>(null);

  // Action feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExportingId, setIsExportingId] = useState<number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchDidMountRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const dirtyCount = Object.keys(dirtyEntries).length;

  const activeWarehouses = useMemo(
    () => warehouses.filter((wh) => !wh.status || wh.status === "active"),
    [warehouses]
  );

  const defaultStartWarehouseId = useMemo(() => {
    if (
      warehouseFilter !== "all" &&
      activeWarehouses.some((wh) => String(wh.id) === warehouseFilter)
    ) {
      return warehouseFilter;
    }
    return activeWarehouses[0] ? String(activeWarehouses[0].id) : "";
  }, [warehouseFilter, activeWarehouses]);

  const showSuccess = useCallback((msg: string, ms = 4500) => {
    setErrorMsg(null);
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, ms);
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

  // Debounce search input (skip initial mount)
  useEffect(() => {
    if (!searchDidMountRef.current) {
      searchDidMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const forceCloseWorksheet = useCallback(() => {
    setSelectedAudit(null);
    setWorksheetError(null);
    setConfirmCloseWorksheet(false);
    setConfirmMatchRemaining(false);
    setConfirmRefreshWorksheet(false);
    setDirtyEntries({});
    setPendingDraft(null);
    setScanInput("");
  }, []);

  const requestCloseWorksheet = useCallback(() => {
    if (isSubmitting) return;
    if (dirtyCount > 0) {
      setConfirmCloseWorksheet(true);
      setConfirmMatchRemaining(false);
      setConfirmRefreshWorksheet(false);
      return;
    }
    forceCloseWorksheet();
  }, [isSubmitting, dirtyCount, forceCloseWorksheet]);

  // Escape key handler for modals owned directly by this page
  useEffect(() => {
    const anyOwnedOpen =
      Boolean(cancelTargetAudit) || Boolean(completeTargetAudit) || Boolean(selectedAudit);
    if (!anyOwnedOpen) return;
    // Let child modals handle their own Escape key first
    if (isStartAuditOpen || Boolean(qrAudit) || Boolean(editingItem) || isCameraOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isSubmitting) return;
      if (cancelTargetAudit) {
        setCancelTargetAudit(null);
        setCancelModalError(null);
      } else if (completeTargetAudit) {
        setCompleteTargetAudit(null);
        setCompleteModalError(null);
      } else if (selectedAudit) {
        requestCloseWorksheet();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelTargetAudit,
    completeTargetAudit,
    selectedAudit,
    isStartAuditOpen,
    qrAudit,
    editingItem,
    isCameraOpen,
    isSubmitting,
    requestCloseWorksheet,
  ]);

  const fetchWarehouses = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === "success" && Array.isArray(data.data)) {
        setWarehouses(data.data as Warehouse[]);
      }
    } catch {
      // non-blocking
    }
  }, []);

  const fetchAudits = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const qs = params.toString();
      const res = await fetch(`${API_BASE}/inventory/audits${qs ? `?${qs}` : ""}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status === "error") {
        throw new Error(data?.message || "تعذر تحميل قائمة جلسات الجرد");
      }

      const rows = Array.isArray(data?.data) ? (data.data as StockAudit[]) : [];
      setAudits(rows);

      if (data?.summary) {
        setSummary({
          total_audits: Number(data.summary.total_audits ?? 0),
          in_progress_count: Number(data.summary.in_progress_count ?? 0),
          completed_count: Number(data.summary.completed_count ?? 0),
          cancelled_count: Number(data.summary.cancelled_count ?? 0),
          net_variance_value: Number(data.summary.net_variance_value ?? 0),
        });
      } else {
        setSummary({
          total_audits: rows.length,
          in_progress_count: rows.filter((a) => a.status === "in_progress").length,
          completed_count: rows.filter((a) => a.status === "completed").length,
          cancelled_count: rows.filter((a) => a.status === "cancelled").length,
          net_variance_value: rows
            .filter((a) => a.status === "completed")
            .reduce((acc, curr) => acc + Number(curr.net_variance_value ?? 0), 0),
        });
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setLoadError(err instanceof Error ? err.message : "تعذر تحميل قائمة جلسات الجرد");
      setAudits([]);
      setSummary(EMPTY_SUMMARY);
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [statusFilter, warehouseFilter, typeFilter, debouncedSearch]);

  useEffect(() => {
    void fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    void fetchAudits();
  }, [fetchAudits]);

  const fetchAuditDetail = useCallback(async (auditId: number, reveal: boolean) => {
    setIsLoadingDetails(true);
    setWorksheetError(null);
    try {
      const qs = reveal ? "?reveal_blind=1" : "";
      const res = await fetch(`${API_BASE}/inventory/audits/${auditId}${qs}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر تحميل تفاصيل جلسة الجرد");
      }
      const next = json.data as StockAudit;
      setSelectedAudit(next);
      setAudits((prev) => prev.map((a) => (a.id === next.id ? { ...a, ...next } : a)));
      setConfirmRefreshWorksheet(false);
    } catch (err: unknown) {
      setWorksheetError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل الجلسة");
    } finally {
      setIsLoadingDetails(false);
    }
  }, []);

  const openAuditDetails = async (aud: StockAudit) => {
    setErrorMsg(null);
    setWorksheetError(null);
    setConfirmCloseWorksheet(false);
    setConfirmMatchRemaining(false);
    setConfirmRefreshWorksheet(false);
    setRevealBlindCount(false);
    setWorksheetFilter("all");
    setWorksheetSearch("");
    setScanInput("");
    setDirtyEntries({});
    setSelectedAudit(aud);

    const saved = readDraft(aud.id);
    setPendingDraft(
      aud.status === "in_progress" && saved && Object.keys(saved.entries).length > 0 ? saved : null
    );

    await fetchAuditDetail(aud.id, false);
  };

  const handleToggleRevealBlind = async () => {
    if (!selectedAudit) return;
    const next = !revealBlindCount;
    setRevealBlindCount(next);
    await fetchAuditDetail(selectedAudit.id, next);
  };

  const handleLiveRefreshWorksheet = async () => {
    if (!selectedAudit) return;
    if (dirtyCount > 0 && !confirmRefreshWorksheet) {
      setConfirmRefreshWorksheet(true);
      setConfirmCloseWorksheet(false);
      setConfirmMatchRemaining(false);
      return;
    }
    if (dirtyCount > 0) {
      clearDraft(selectedAudit.id);
      setDirtyEntries({});
      setPendingDraft(null);
    }
    setConfirmRefreshWorksheet(false);
    await fetchAuditDetail(selectedAudit.id, revealBlindCount);
    showSuccess("تم تحديث بيانات الجلسة وسحب أحدث عمليات العدّ من الخادم", 3000);
  };

  const handleApplyDraft = () => {
    if (!selectedAudit || !pendingDraft) return;
    setWorksheetError(null);
    const entries = pendingDraft.entries;
    const isMasked = Boolean(selectedAudit.blind_masked);
    const updatedItems = (selectedAudit.items || []).map((it) => {
      const draft = entries[String(it.product_id)];
      if (!draft) return it;
      const newCount = draft.counted_quantity;
      const systemVal = it.system_quantity;
      const variance =
        !isMasked && systemVal !== null && newCount !== null
          ? Number((newCount - Number(systemVal)).toFixed(2))
          : null;
      const unitCost =
        it.unit_cost !== null && it.unit_cost !== undefined ? Number(it.unit_cost) : null;
      const varianceValue =
        !isMasked && variance !== null && unitCost !== null
          ? Number((variance * unitCost).toFixed(2))
          : null;
      return {
        ...it,
        counted_quantity: newCount,
        notes: draft.notes !== undefined ? draft.notes : it.notes,
        variance,
        variance_value: varianceValue,
      };
    });
    setSelectedAudit({ ...selectedAudit, items: updatedItems });
    setDirtyEntries(entries);
    setPendingDraft(null);
    showSuccess("تمت استعادة مسودة العدّ غير المحفوظة من المتصفح");
  };

  const handleDiscardDraft = () => {
    if (!selectedAudit) return;
    clearDraft(selectedAudit.id);
    setPendingDraft(null);
  };

  const handleStartAuditSubmit = async (payload: {
    warehouse_id: number;
    type: "guided" | "blind";
    scope: StockAuditScope;
    scope_value?: string;
    auto_create_waste: boolean;
    notes?: string;
  }): Promise<boolean> => {
    setStartModalError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر بدء جلسة الجرد");
      }

      setIsStartAuditOpen(false);
      setStartModalError(null);
      setWorksheetError(null);
      setRevealBlindCount(false);
      setDirtyEntries({});
      setPendingDraft(null);
      setConfirmCloseWorksheet(false);
      setConfirmMatchRemaining(false);
      setConfirmRefreshWorksheet(false);
      setSelectedAudit(json.data as StockAudit);
      showSuccess(json?.message || "تم بدء جلسة الجرد المخزني بنجاح");
      await fetchAudits();
      return true;
    } catch (err: unknown) {
      setStartModalError(err instanceof Error ? err.message : "حدث خطأ أثناء بدء الجرد");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateItemField = (
    itemId: number,
    patch: { counted_quantity?: number | null; notes?: string }
  ) => {
    if (!selectedAudit) return;
    const isMasked = Boolean(selectedAudit.blind_masked);

    let targetProductId: number | null = null;
    let nextEntry: AuditDraftEntry | null = null;

    const updatedItems = (selectedAudit.items || []).map((it) => {
      if (it.id !== itemId) return it;
      targetProductId = it.product_id;
      const newCount =
        patch.counted_quantity !== undefined ? patch.counted_quantity : it.counted_quantity;
      const newNotes = patch.notes !== undefined ? patch.notes : (it.notes ?? undefined);
      nextEntry = { counted_quantity: newCount, notes: newNotes };

      const systemVal = it.system_quantity;
      const variance =
        !isMasked && systemVal !== null && newCount !== null
          ? Number((newCount - Number(systemVal)).toFixed(2))
          : null;
      const unitCost =
        it.unit_cost !== null && it.unit_cost !== undefined ? Number(it.unit_cost) : null;
      const varianceValue =
        !isMasked && variance !== null && unitCost !== null
          ? Number((variance * unitCost).toFixed(2))
          : null;

      return {
        ...it,
        counted_quantity: newCount,
        notes: newNotes,
        variance,
        variance_value: varianceValue,
      };
    });

    const countedItems = updatedItems.filter((i) => i.counted_quantity !== null).length;
    const newTotalVariance = isMasked
      ? null
      : updatedItems.reduce((acc, curr) => acc + Number(curr.variance ?? 0), 0);

    const updatedAudit: StockAudit = {
      ...selectedAudit,
      items: updatedItems,
      counted_items: countedItems,
      uncounted_items: Math.max(0, updatedItems.length - countedItems),
      total_variance: newTotalVariance,
    };

    setSelectedAudit(updatedAudit);
    setConfirmCloseWorksheet(false);
    if (targetProductId !== null && nextEntry) {
      setDirtyEntries((prev) => {
        const merged = { ...prev, [String(targetProductId)]: nextEntry! };
        saveDraft(selectedAudit.id, merged);
        return merged;
      });
    }
  };

  const handleSaveAuditCounts = async (
    audit: StockAudit,
    onlyDirty = true
  ): Promise<StockAudit> => {
    const dirtyIds = Object.keys(dirtyEntries);
    const sourceItems = (audit.items || []).filter((it) => {
      if (onlyDirty) {
        return dirtyIds.includes(String(it.product_id));
      }
      return it.counted_quantity !== null || Boolean(it.notes);
    });

    if (sourceItems.length === 0) {
      return audit;
    }

    const qs = revealBlindCount ? "?reveal_blind=1" : "";
    const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/items${qs}`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        items: sourceItems.map((it) => ({
          product_id: it.product_id,
          counted_quantity: it.counted_quantity === null ? null : Number(it.counted_quantity),
          mode: "set",
          notes: it.notes ?? undefined,
        })),
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === "error") {
      throw new Error(json?.message || "تعذر حفظ أرقام العد الفعلي");
    }

    clearDraft(audit.id);
    setDirtyEntries({});
    setPendingDraft(null);
    setConfirmCloseWorksheet(false);
    if (json?.data) {
      const updated = json.data as StockAudit;
      setSelectedAudit(updated);
      setAudits((prev) => prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
      return updated;
    }
    return audit;
  };

  const handleBarcodeScan = async (rawCode: string): Promise<CameraScanFeedback | null> => {
    if (!selectedAudit) return null;
    const code = rawCode.trim();
    if (!code) return null;
    if (selectedAudit.status !== "in_progress") {
      return {
        type: "error",
        code,
        message: "لا يمكن مسح أصناف لجلسة مغلقة.",
        timestamp: Date.now(),
      };
    }

    const qty = Math.max(0.01, parseFloat(scanQty) || 1);
    setIsScanning(true);
    try {
      const qs = revealBlindCount ? "?reveal_blind=1" : "";
      const res = await fetch(`${API_BASE}/inventory/audits/${selectedAudit.id}/scan${qs}`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          barcode: code,
          mode: "increment",
          quantity: qty,
          use_unit_factor: true,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data?.item) {
        return {
          type: "error",
          code,
          message: json?.message || "الصنف غير موجود بهذا الباركود",
          timestamp: Date.now(),
        };
      }

      const updatedAudit = json.data.audit as StockAudit;
      const scannedItem = json.data.item as StockAuditItem;
      setSelectedAudit(updatedAudit);
      setAudits((prev) =>
        prev.map((a) => (a.id === updatedAudit.id ? { ...a, ...updatedAudit } : a))
      );
      return {
        type: json.data.was_added ? "added" : "updated",
        code,
        message: `${scannedItem.product?.name || code} ← ${formatArNumber(scannedItem.counted_quantity ?? 0)}`,
        timestamp: Date.now(),
      };
    } catch {
      return {
        type: "error",
        code,
        message: "فشل الاتصال بالخادم أثناء المسح",
        timestamp: Date.now(),
      };
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    setWorksheetError(null);
    const feedback = await handleBarcodeScan(scanInput);
    if (feedback) {
      if (feedback.type === "error") {
        setWorksheetError(feedback.message);
      } else {
        showSuccess(`تم المسح التراكمي: ${feedback.message}`, 3000);
      }
    }
    setScanInput("");
    scanInputRef.current?.focus();
  };

  const handleMatchRemaining = async () => {
    if (!selectedAudit) return;
    setWorksheetError(null);
    setConfirmMatchRemaining(false);
    setIsSubmitting(true);
    try {
      // Save any pending edits first so matched items don't overwrite them
      if (Object.keys(dirtyEntries).length > 0) {
        await handleSaveAuditCounts(selectedAudit, true);
      }
      const res = await fetch(`${API_BASE}/inventory/audits/${selectedAudit.id}/match-remaining`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر مطابقة الأصناف المتبقية");
      }
      if (json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      showSuccess(json?.message || "تمت مطابقة الأصناف غير المجرودة بالرصيد الدفتري");
      await fetchAudits();
    } catch (err: unknown) {
      setWorksheetError(err instanceof Error ? err.message : "حدث خطأ أثناء المطابقة");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCompleteModal = (audit: StockAudit) => {
    setCompleteModalError(null);
    setCompleteTargetAudit(audit);
    setUncountedPolicy("skip");
    setConfirmZeroUncounted(false);
    setReconcileMode((audit.movement_warning_count ?? 0) > 0 ? "delta" : "snapshot");
    setAutoCreateWaste(Boolean(audit.auto_create_waste));
    setPostAccounting(true);
    setManagerPassword("");
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTargetAudit) return;
    if (uncountedPolicy === "zero" && !confirmZeroUncounted) {
      setCompleteModalError("يرجى تأكيد الموافقة على تصفير الأصناف غير المجرودة قبل المتابعة.");
      return;
    }

    setCompleteModalError(null);
    setIsSubmitting(true);
    try {
      // Save any unsaved local edits if completing the currently opened worksheet
      if (
        selectedAudit &&
        selectedAudit.id === completeTargetAudit.id &&
        Object.keys(dirtyEntries).length > 0
      ) {
        await handleSaveAuditCounts(selectedAudit, true);
      }

      const res = await fetch(`${API_BASE}/inventory/audits/${completeTargetAudit.id}/complete`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          uncounted_policy: uncountedPolicy,
          confirm_zero_uncounted: uncountedPolicy === "zero" ? confirmZeroUncounted : undefined,
          reconcile_mode: reconcileMode,
          auto_create_waste: autoCreateWaste,
          post_accounting: postAccounting,
          manager_password: managerPassword.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر اعتماد وتسوية الجرد");
      }

      clearDraft(completeTargetAudit.id);
      setDirtyEntries({});
      setPendingDraft(null);
      setConfirmCloseWorksheet(false);
      setConfirmMatchRemaining(false);
      setConfirmRefreshWorksheet(false);
      if (selectedAudit?.id === completeTargetAudit.id && json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      setCompleteTargetAudit(null);
      setCompleteModalError(null);
      showSuccess(json?.message || "تم اعتماد الجرد الفعلي وتسوية الأرصدة بنجاح", 6000);
      await fetchAudits();
    } catch (err: unknown) {
      setCompleteModalError(err instanceof Error ? err.message : "حدث خطأ أثناء اعتماد الجرد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetAudit) return;
    setCancelModalError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits/${cancelTargetAudit.id}/cancel`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          reason: cancelReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إلغاء جلسة الجرد");
      }
      clearDraft(cancelTargetAudit.id);
      setDirtyEntries({});
      setPendingDraft(null);
      setConfirmCloseWorksheet(false);
      setConfirmMatchRemaining(false);
      setConfirmRefreshWorksheet(false);
      if (selectedAudit?.id === cancelTargetAudit.id && json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      setCancelTargetAudit(null);
      setCancelReason("");
      setCancelModalError(null);
      showSuccess(json?.message || "تم إلغاء الجلسة وإبطال رموز QR المرتبطة بها");
      await fetchAudits();
    } catch (err: unknown) {
      setCancelModalError(err instanceof Error ? err.message : "حدث خطأ أثناء إلغاء الجلسة");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCsv = async (audit: StockAudit) => {
    const insideWorksheet = selectedAudit?.id === audit.id;
    if (insideWorksheet) setWorksheetError(null);
    else setErrorMsg(null);

    setIsExportingId(audit.id);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/export`, {
        method: "GET",
        headers: getAuthHeaders({ omitContentType: true }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.message || "تعذر تصدير ملف CSV");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stock-audit-${audit.audit_number}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(`تم تصدير تقرير الجلسة ${audit.audit_number} بصيغة CSV`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء التصدير";
      if (insideWorksheet) setWorksheetError(msg);
      else setErrorMsg(msg);
    } finally {
      setIsExportingId(null);
    }
  };

  const handleSaveManualEdits = async (closeAfterSave = false) => {
    if (!selectedAudit) return;
    setWorksheetError(null);
    if (Object.keys(dirtyEntries).length === 0) {
      if (closeAfterSave) {
        forceCloseWorksheet();
      } else {
        showSuccess("لا توجد تعديلات محلية جديدة للحفظ", 3000);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      // Only send modified items so concurrent mobile QR counts are never overwritten
      await handleSaveAuditCounts(selectedAudit, true);
      showSuccess("تم حفظ التعديلات المحلية بنجاح دون التأثير على عدّ الجوال");
      await fetchAudits();
      if (closeAfterSave) {
        forceCloseWorksheet();
      }
    } catch (err: unknown) {
      setWorksheetError(err instanceof Error ? err.message : "تعذر حفظ أرقام الجرد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasActiveFilters =
    statusFilter !== "all" ||
    warehouseFilter !== "all" ||
    typeFilter !== "all" ||
    searchInput.trim().length > 0;

  const clearFilters = () => {
    setStatusFilter("all");
    setWarehouseFilter("all");
    setTypeFilter("all");
    setSearchInput("");
    setDebouncedSearch("");
  };

  const worksheetItems = useMemo(() => {
    if (!selectedAudit?.items) return [];
    const q = worksheetSearch.trim().toLowerCase();
    const isMasked = Boolean(selectedAudit.blind_masked);

    return selectedAudit.items.filter((it) => {
      if (q) {
        const hay = `${it.product?.name || ""} ${it.product?.barcode || ""} ${it.product?.category || ""} ${it.location_bin || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (worksheetFilter === "uncounted") return it.counted_quantity === null;
      if (worksheetFilter === "matched") {
        if (it.counted_quantity === null || isMasked || it.variance === null) return false;
        return Math.abs(Number(it.variance)) < 0.0001;
      }
      if (worksheetFilter === "variance") {
        if (it.counted_quantity === null || isMasked || it.variance === null) return false;
        return Math.abs(Number(it.variance)) >= 0.0001;
      }
      return true;
    });
  }, [selectedAudit, worksheetFilter, worksheetSearch]);

  const worksheetCounts = useMemo(() => {
    const items = selectedAudit?.items || [];
    const isMasked = Boolean(selectedAudit?.blind_masked);
    const total = items.length;
    const counted = items.filter((i) => i.counted_quantity !== null).length;
    const uncounted = total - counted;
    const matched = isMasked
      ? 0
      : items.filter(
          (i) =>
            i.counted_quantity !== null &&
            i.variance !== null &&
            Math.abs(Number(i.variance)) < 0.0001
        ).length;
    const variance = isMasked
      ? 0
      : items.filter(
          (i) =>
            i.counted_quantity !== null &&
            i.variance !== null &&
            Math.abs(Number(i.variance)) >= 0.0001
        ).length;
    const shortageVal = isMasked
      ? 0
      : items.reduce(
          (acc, i) =>
            Number(i.variance_value ?? 0) < 0 ? acc + Math.abs(Number(i.variance_value ?? 0)) : acc,
          0
        );
    const surplusVal = isMasked
      ? 0
      : items.reduce(
          (acc, i) => (Number(i.variance_value ?? 0) > 0 ? acc + Number(i.variance_value ?? 0) : acc),
          0
        );
    return {
      total,
      counted,
      uncounted,
      matched,
      variance,
      shortageVal: Number(shortageVal.toFixed(2)),
      surplusVal: Number(surplusVal.toFixed(2)),
      netVal: Number((surplusVal - shortageVal).toFixed(2)),
    };
  }, [selectedAudit]);

  const canEditWorksheetProducts = selectedAudit?.status === "in_progress";
  const worksheetTableColSpan = canEditWorksheetProducts ? 9 : 8;

  return (
    <div className="space-y-5">
      <InventorySubNav />

      {feedbackMsg && (
        <div
          role="status"
          className="print:hidden p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-[#0F4C3A] dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            aria-label="إخفاء التنبيه"
            className="text-[#0F4C3A] dark:text-emerald-300 hover:opacity-75 p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="print:hidden p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="إخفاء الخطأ"
            className="text-rose-700 dark:text-rose-300 hover:opacity-75 p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main page content (hidden while printing worksheet) */}
      <div className="space-y-5 print:hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <Link
                href="/admin/inventory"
                className="hover:text-[#0F4C3A] dark:hover:text-emerald-400 transition-colors"
              >
                المخازن والجرد
              </Link>
              <span>/</span>
              <span className="text-slate-900 dark:text-slate-100 font-bold">الجرد الفعلي والمطابقة</span>
            </div>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
              <span>الجرد المخزني الفعلي وتسوية الفروقات</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              جرد موجه وأعمى، مسح باركود تراكمي، جرد بالهاتف عبر QR مؤقت، وتقييم مالي ومحاسبي للفروقات
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchAudits()}
              disabled={isLoading}
              aria-label="تحديث القائمة"
              title="تحديث القائمة"
              className="inline-flex items-center justify-center p-2.5 rounded-xl text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/admin/inventory"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] transition-colors border border-slate-200 dark:border-slate-700"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>لوحة المخزون</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setStartModalError(null);
                setIsStartAuditOpen(true);
              }}
              className="flex items-center gap-2 bg-[#0F4C3A] dark:bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>بدء جلسة جرد جديدة</span>
            </button>
          </div>
        </div>

        {/* Load Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-bold text-rose-700 dark:text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchAudits()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-white hover:bg-rose-700 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}

        {/* KPI Cards (Server summary unaffected by status filter) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">إجمالي الجلسات</p>
              <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {formatArNumber(summary.total_audits)}
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                ملغى: <span className="tabular-nums">{formatArNumber(summary.cancelled_count)}</span>
              </span>
            </div>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-400 rounded-xl">
              <FileCheck2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">جلسات قيد التنفيذ</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {formatArNumber(summary.in_progress_count)}
              </p>
              <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                مفتوحة للعدّ والمطابقة
              </span>
            </div>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-xl">
              <RotateCcw className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">جلسات معتمدة ومسواة</p>
              <p className="text-2xl font-black text-[#0F4C3A] dark:text-emerald-400 mt-1 tabular-nums">
                {formatArNumber(summary.completed_count)}
              </p>
              <span className="text-[11px] text-[#0F4C3A] dark:text-emerald-300 font-semibold">
                تم تحديث المخزن والكتالوج
              </span>
            </div>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-400 rounded-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">صافي الأثر المالي (المعتمدة)</p>
              <p
                className={`text-2xl font-black mt-1 tabular-nums ${
                  summary.net_variance_value < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : summary.net_variance_value > 0
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-[#0F4C3A] dark:text-emerald-400"
                }`}
              >
                {summary.net_variance_value > 0 ? "+" : ""}
                {formatArNumber(summary.net_variance_value)}{" "}
                <span className="text-xs font-bold">{currencySymbol}</span>
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                بتكلفة الشراء للجرد المعتمد
              </span>
            </div>
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-xl">
              <Calculator className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col gap-3 bg-white dark:bg-[#0e261d] p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="بحث برقم الجلسة، المستودع، الرف أو المدقق..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <select
              aria-label="تصفية حسب المستودع"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل المستودعات</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={String(wh.id)}>
                  {wh.code} | {wh.name}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب نوع الجرد"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل الأنواع</option>
              <option value="guided">موجه</option>
              <option value="blind">أعمى (سري)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح الفلاتر</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">الحالة:</span>
            {[
              { id: "all", label: "الكل", count: summary.total_audits },
              { id: "in_progress", label: "قيد التنفيذ", count: summary.in_progress_count },
              { id: "completed", label: "مكتمل ومسوى", count: summary.completed_count },
              { id: "cancelled", label: "ملغى", count: summary.cancelled_count },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  statusFilter === st.id
                    ? "bg-[#0F4C3A] dark:bg-emerald-600 text-white shadow-xs"
                    : "bg-slate-50 dark:bg-[#133327] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#194232] border border-slate-200/70 dark:border-slate-700/70"
                }`}
              >
                <span>{st.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                    statusFilter === st.id
                      ? "bg-white/20 text-white"
                      : "bg-slate-200/70 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {formatArNumber(st.count)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Audits Table */}
        <div className="bg-white dark:bg-[#0e261d] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#133327] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/80">
                  <th className="py-3 px-4 font-bold">رقم الجلسة</th>
                  <th className="py-3 px-4 font-bold">المستودع</th>
                  <th className="py-3 px-4 font-bold">النوع / النطاق</th>
                  <th className="py-3 px-4 font-bold">التقدم والجوال</th>
                  <th className="py-3 px-4 font-bold text-center">إجمالي الفارق</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 space-y-2">
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-9 w-full" />
                    </td>
                  </tr>
                ) : audits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      <FileCheck2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="font-bold text-slate-700 dark:text-slate-300">
                        {hasActiveFilters ? "لا توجد جلسات جرد مطابقة للفلاتر الحالية" : "لا توجد عمليات جرد مسجلة"}
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="mt-2 text-xs font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline"
                        >
                          إعادة ضبط الفلاتر
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  audits.map((aud) => {
                    const total = aud.total_items ?? 0;
                    const counted = aud.counted_items ?? 0;
                    const pct = total > 0 ? Math.min(100, Math.round((counted / total) * 100)) : 0;
                    const isBlindOpen = aud.type === "blind" && aud.status === "in_progress";

                    return (
                      <tr
                        key={aud.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/60 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <span
                            dir="ltr"
                            className="inline-block font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                          >
                            {aud.audit_number}
                          </span>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            {formatArDate(aud.created_at, true)}
                          </span>
                          {aud.auditor?.name && (
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                              المدقق: {aud.auditor.name}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {aud.warehouse?.name || "—"}
                          </span>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            كود:{" "}
                            <span dir="ltr" className="font-mono">
                              {aud.warehouse?.code || "—"}
                            </span>
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                aud.type === "guided"
                                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                                  : "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                              }`}
                            >
                              {aud.type === "guided" ? "موجه" : "أعمى"}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {SCOPE_LABELS[aud.scope || "all"] || "كلي"}
                              {aud.scope_value ? `: ${aud.scope_value}` : ""}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 min-w-[160px]">
                          <div className="flex items-center justify-between text-[11px] mb-1 tabular-nums">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatArNumber(counted)} / {formatArNumber(total)}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0F4C3A] dark:bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {(aud.active_mobile_sessions_count ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                              <Smartphone className="w-3 h-3" />
                              <span className="tabular-nums">
                                {formatArNumber(aud.active_mobile_sessions_count ?? 0)}
                              </span>{" "}
                              جلسة QR نشطة
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-black tabular-nums">
                          {isBlindOpen ? (
                            <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded-md">
                              سري (أعمى)
                            </span>
                          ) : (
                            <div>
                              <span
                                className={
                                  Number(aud.total_variance ?? 0) === 0
                                    ? "text-[#0F4C3A] dark:text-emerald-400"
                                    : Number(aud.total_variance ?? 0) > 0
                                    ? "text-blue-600 dark:text-blue-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }
                              >
                                {Number(aud.total_variance ?? 0) > 0
                                  ? `+${formatArNumber(aud.total_variance ?? 0)}`
                                  : formatArNumber(aud.total_variance ?? 0)}{" "}
                                وحدة
                              </span>
                              {aud.net_variance_value !== null &&
                                aud.net_variance_value !== undefined && (
                                  <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                                    {Number(aud.net_variance_value) > 0 ? "+" : ""}
                                    {formatArNumber(aud.net_variance_value)} {currencySymbol}
                                  </span>
                                )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-full border whitespace-nowrap ${
                              aud.status === "completed"
                                ? "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70"
                                : aud.status === "cancelled"
                                ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70"
                                : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70"
                            }`}
                          >
                            {aud.status === "completed"
                              ? "معتمد ومسوى"
                              : aud.status === "cancelled"
                              ? "ملغى"
                              : "قيد التنفيذ"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => void openAuditDetails(aud)}
                              className="flex items-center gap-1 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>فتح</span>
                            </button>

                            {aud.status === "in_progress" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setQrAudit(aud)}
                                  className="flex items-center gap-1 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-950/80 text-purple-700 dark:text-purple-300 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-purple-200 dark:border-purple-800/70 transition-colors"
                                  title="إنشاء رمز QR مؤقت للجرد بالهاتف"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>QR</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openCompleteModal(aud)}
                                  disabled={isSubmitting}
                                  className="flex items-center gap-1 bg-[#0F4C3A] dark:bg-emerald-600 text-white hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-xs transition-colors disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>تسوية</span>
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleExportCsv(aud)}
                              disabled={isExportingId === aud.id}
                              aria-label={`تصدير CSV للجلسة ${aud.audit_number}`}
                              className="flex items-center gap-1 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] text-slate-600 dark:text-slate-300 px-2 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
                              title="تصدير CSV متوافق مع Excel"
                            >
                              {isExportingId === aud.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>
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
      </div>

      {/* Stock Counting & Variance Reconciliation Modal */}
      {selectedAudit && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 print:static print:bg-white print:p-0 print:block print:backdrop-blur-none"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestCloseWorksheet();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-worksheet-title"
            className="bg-white dark:bg-[#0e261d] print:bg-white print:text-slate-900 w-full max-w-6xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-4 sm:p-6 max-h-[94dvh] flex flex-col print:max-h-none print:shadow-none print:border-0 print:p-0"
          >
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-3 print:border-slate-300">
              <div>
                <h2
                  id="audit-worksheet-title"
                  className="text-base font-black text-slate-900 dark:text-slate-100 print:text-slate-900 flex flex-wrap items-center gap-2"
                >
                  <FileCheck2 className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400 print:text-slate-900" />
                  <span dir="ltr" className="font-mono">
                    {selectedAudit.audit_number}
                  </span>
                  <span>— {selectedAudit.warehouse?.name || "مستودع"}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      selectedAudit.type === "guided"
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                        : "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                    }`}
                  >
                    {selectedAudit.type === "guided" ? "موجه" : "أعمى"}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    نطاق: {SCOPE_LABELS[selectedAudit.scope || "all"] || "كلي"}
                    {selectedAudit.scope_value ? ` (${selectedAudit.scope_value})` : ""}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-600 mt-0.5">
                  المدقق: {selectedAudit.auditor?.name || "غير محدد"} | تاريخ البدء:{" "}
                  {formatArDate(selectedAudit.created_at, true)}
                  {selectedAudit.journal_entry_id && (
                    <span className="mr-2 text-[#0F4C3A] dark:text-emerald-400 font-bold tabular-nums">
                      | قيد محاسبي رقم #{selectedAudit.journal_entry_id}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => void handleLiveRefreshWorksheet()}
                  disabled={isLoadingDetails || isSubmitting}
                  title="سحب أحدث عمليات المسح والعدّ من الهاتف"
                  aria-label="تحديث بيانات الجلسة"
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDetails ? "animate-spin" : ""}`} />
                  <span>تحديث</span>
                </button>

                {selectedAudit.type === "blind" && selectedAudit.status === "in_progress" && (
                  <button
                    type="button"
                    onClick={() => void handleToggleRevealBlind()}
                    disabled={isLoadingDetails}
                    className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-950/80 px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/70 transition-colors disabled:opacity-50"
                  >
                    {revealBlindCount ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{revealBlindCount ? "إخفاء الدفتري" : "كشف الدفتري للمطابقة"}</span>
                  </button>
                )}

                {selectedAudit.status === "in_progress" && (
                  <button
                    type="button"
                    onClick={() => setQrAudit(selectedAudit)}
                    className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>جرد بالهاتف (QR)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleExportCsv(selectedAudit)}
                  disabled={isExportingId === selectedAudit.id}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
                >
                  {isExportingId === selectedAudit.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const allItems = selectedAudit.items ?? [];
                    const missing = allItems.filter((it) => !it.product?.barcode || !it.product.barcode.trim());
                    const target = missing.length > 0 ? missing : allItems;
                    setBarcodeItems(
                      target
                        .filter((it) => it.product?.id || it.product_id)
                        .map((it) => ({
                          id: Number(it.product?.id ?? it.product_id),
                          name: String(it.product?.name ?? `صنف #${it.product_id}`),
                          barcode: it.product?.barcode ?? null,
                          price: it.product?.price ? Number(it.product.price) : null,
                          unit: it.product?.unit ?? "وحدة",
                        }))
                    );
                  }}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 transition-colors"
                  title="طباعة ملصقات باركود للأصناف بدون باركود أو أصناف الورقة"
                >
                  <Barcode className="w-3.5 h-3.5" />
                  <span>ملصقات</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>

                <button
                  type="button"
                  onClick={requestCloseWorksheet}
                  aria-label="إغلاق ورقة الجرد"
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Inline Worksheet Error */}
            {worksheetError && (
              <div
                role="alert"
                className="print:hidden mb-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{worksheetError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setWorksheetError(null)}
                  aria-label="إغلاق رسالة الخطأ"
                  className="p-0.5 hover:opacity-75"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Unsaved Refresh Confirm Banner */}
            {confirmRefreshWorksheet && (
              <div className="print:hidden mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    لديك ({formatArNumber(dirtyCount)}) تعديل غير محفوظ. التحديث من الخادم سيلغي هذه التعديلات المحلية.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleLiveRefreshWorksheet()}
                    className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700"
                  >
                    تحديث وإلغاء التعديلات
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRefreshWorksheet(false)}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-[#133327] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    تراجع
                  </button>
                </div>
              </div>
            )}

            {/* Draft Recovery Banner */}
            {pendingDraft && (
              <div className="print:hidden mb-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-bold">
                  <History className="w-4 h-4 shrink-0" />
                  <span>
                    توجد مسودة عدّ محلية غير محفوظة ({formatArNumber(Object.keys(pendingDraft.entries).length)} صنف) من{" "}
                    {formatArDate(pendingDraft.updatedAt, true)}.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyDraft}
                    className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700"
                  >
                    استعادة المسودة
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-[#133327] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70 font-bold hover:bg-blue-100 dark:hover:bg-blue-950/60"
                  >
                    تجاهل
                  </button>
                </div>
              </div>
            )}

            {/* Live Movement Warning Banner */}
            {!selectedAudit.blind_masked && (selectedAudit.movement_warning_count ?? 0) > 0 && (
              <div className="print:hidden mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  تنبيه حركة أثناء الجرد: تغيّر الرصيد الفعلي لـ{" "}
                  <span className="tabular-nums">
                    {formatArNumber(selectedAudit.movement_warning_count ?? 0)}
                  </span>{" "}
                  صنف منذ بدء الجلسة (مبيعات/مشتريات/تحويلات). عند الاعتماد يُنصح باختيار وضع تسوية «الفارق فقط (Delta)».
                </span>
              </div>
            )}

            {/* Scan Bar + Filters */}
            <div className="print:hidden mb-3 space-y-2.5">
              {selectedAudit.status === "in_progress" && (
                <form
                  onSubmit={handleScanFormSubmit}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50 dark:bg-[#133327] p-2.5 rounded-xl border border-slate-200 dark:border-slate-700"
                >
                  <div className="relative flex-1">
                    <ScanLine className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={scanInputRef}
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder="امسح الباركود (الأساسي أو الفرعي/الكرتون) واضغط Enter للعدّ التراكمي..."
                      className="w-full pl-3 pr-9 py-2 text-xs bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                        الكمية:
                      </span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={scanQty}
                        onChange={(e) => setScanQty(e.target.value)}
                        className="w-14 text-center text-xs font-black bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isScanning || !scanInput.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#0F4C3A] dark:bg-emerald-600 text-white text-xs font-bold hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {isScanning ? "..." : "إضافة +"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCameraOpen(true)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#194232]"
                    >
                      <Camera className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                      <span>كاميرا</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "all" as const, label: `الكل (${formatArNumber(worksheetCounts.total)})` },
                    {
                      id: "uncounted" as const,
                      label: `غير مجرود (${formatArNumber(worksheetCounts.uncounted)})`,
                    },
                    ...(!selectedAudit.blind_masked
                      ? [
                          {
                            id: "matched" as const,
                            label: `متطابق (${formatArNumber(worksheetCounts.matched)})`,
                          },
                          {
                            id: "variance" as const,
                            label: `فروقات فقط (${formatArNumber(worksheetCounts.variance)})`,
                          },
                        ]
                      : []),
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorksheetFilter(tab.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors tabular-nums ${
                        worksheetFilter === tab.id
                          ? "bg-[#0F4C3A] dark:bg-emerald-600 text-white"
                          : "bg-slate-100 dark:bg-[#133327] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#194232]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={worksheetSearch}
                    onChange={(e) => setWorksheetSearch(e.target.value)}
                    placeholder="فلترة بالاسم، الباركود، القسم..."
                    className="w-full pl-2.5 pr-8 py-1.5 text-[11px] bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Counting Worksheet Table */}
            <div className="overflow-y-auto flex-1 space-y-3 print:overflow-visible">
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700/80 rounded-xl print:overflow-visible print:border-slate-300">
                <table className="w-full min-w-[920px] text-right text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#133327] print:bg-slate-100 z-10 print:static">
                    <tr className="text-slate-500 dark:text-slate-400 print:text-slate-700 border-b border-slate-200 dark:border-slate-700/80 print:border-slate-300">
                      <th className="py-2.5 px-3 font-bold">الصنف</th>
                      <th className="py-2.5 px-3 font-bold">الباركود</th>
                      <th className="py-2.5 px-3 font-bold text-center">الرصيد الدفتري</th>
                      <th className="py-2.5 px-3 font-bold text-center">العدد الفعلي</th>
                      <th className="py-2.5 px-3 font-bold text-center">الفارق</th>
                      <th className="py-2.5 px-3 font-bold text-center">
                        التكلفة / القيمة ({currencySymbol})
                      </th>
                      <th className="py-2.5 px-3 font-bold text-center">المصدر / العدّاد</th>
                      <th className="py-2.5 px-3 font-bold">ملاحظات</th>
                      {canEditWorksheetProducts && (
                        <th className="py-2.5 px-3 font-bold text-center print:hidden">إجراء</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 print:divide-slate-200">
                    {isLoadingDetails ? (
                      <tr>
                        <td
                          colSpan={worksheetTableColSpan}
                          className="py-10 text-center text-slate-500 dark:text-slate-400"
                        >
                          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0F4C3A] dark:text-emerald-400" />
                          <span>جاري تحديث بيانات الجلسة من الخادم...</span>
                        </td>
                      </tr>
                    ) : worksheetItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={worksheetTableColSpan}
                          className="py-10 text-center text-slate-500 dark:text-slate-400 font-semibold"
                        >
                          لا توجد أصناف مطابقة للفلتر الحالي.
                        </td>
                      </tr>
                    ) : (
                      worksheetItems.map((it) => {
                        const isMasked = Boolean(selectedAudit.blind_masked);
                        const unit = it.product?.unit || "قطعة";
                        const isUncounted = it.counted_quantity === null;
                        const varianceNum = it.variance === null ? null : Number(it.variance);
                        const isDirty = Boolean(dirtyEntries[String(it.product_id)]);

                        return (
                          <tr
                            key={it.id}
                            className={`hover:bg-slate-50/70 dark:hover:bg-[#133327]/50 ${
                              isDirty
                                ? "bg-amber-50/40 dark:bg-amber-950/20"
                                : !isUncounted && !isMasked && varianceNum !== null && varianceNum !== 0
                                ? varianceNum < 0
                                  ? "bg-rose-50/35 dark:bg-rose-950/20"
                                  : "bg-blue-50/35 dark:bg-blue-950/20"
                                : ""
                            }`}
                          >
                            <td className="py-2 px-3">
                              <span className="font-bold text-slate-900 dark:text-slate-100 print:text-slate-900 block">
                                {it.product?.name || "صنف"}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 print:text-slate-600">
                                {[it.product?.category, it.location_bin ? `رف: ${it.location_bin}` : null]
                                  .filter(Boolean)
                                  .join(" • ") || "—"}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <span
                                dir="ltr"
                                className="inline-block font-mono text-[11px] text-slate-600 dark:text-slate-300 print:text-slate-700"
                              >
                                {it.product?.barcode || "—"}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-slate-900 dark:text-slate-100 print:text-slate-900 tabular-nums">
                              {isMasked ? (
                                <span className="text-[10px] text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded">
                                  مخفي (أعمى)
                                </span>
                              ) : (
                                <div>
                                  <span>
                                    {formatArNumber(it.system_quantity ?? 0)} {unit}
                                  </span>
                                  {it.has_movement_since_start && (
                                    <span
                                      className="block text-[10px] text-amber-700 dark:text-amber-300 font-bold"
                                      title="حدثت حركة بيع/شراء/تحويل على هذا الصنف منذ بدء الجرد"
                                    >
                                      حركة حية ({formatArNumber(it.live_system_quantity ?? it.system_quantity ?? 0)})
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center tabular-nums">
                              {selectedAudit.status !== "in_progress" ? (
                                <span className="font-black text-slate-900 dark:text-slate-100 print:text-slate-900">
                                  {isUncounted ? (
                                    <span className="text-slate-400 font-normal">غير مجرود</span>
                                  ) : (
                                    `${formatArNumber(it.counted_quantity ?? 0)} ${unit}`
                                  )}
                                </span>
                              ) : (
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="—"
                                  aria-label={`العدد الفعلي للصنف ${it.product?.name || ""}`}
                                  value={it.counted_quantity === null ? "" : String(it.counted_quantity)}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    handleUpdateItemField(it.id, {
                                      counted_quantity:
                                        val === "" ? null : Math.max(0, parseFloat(val) || 0),
                                    });
                                  }}
                                  className="w-20 px-2 py-1 text-center font-black bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 tabular-nums print:border-slate-300 print:bg-white print:text-slate-900"
                                />
                              )}
                            </td>
                            <td className="py-2 px-3 text-center font-black tabular-nums">
                              {isMasked || isUncounted || varianceNum === null ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <span
                                  className={
                                    varianceNum === 0
                                      ? "text-[#0F4C3A] dark:text-emerald-400"
                                      : varianceNum > 0
                                      ? "text-blue-600 dark:text-blue-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }
                                >
                                  {varianceNum > 0 ? `+${formatArNumber(varianceNum)}` : formatArNumber(varianceNum)}{" "}
                                  {unit}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center tabular-nums">
                              {isMasked ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <div>
                                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                    تكلفة: {formatArNumber(it.unit_cost ?? 0)}
                                  </span>
                                  {!isUncounted &&
                                    it.variance_value !== null &&
                                    it.variance_value !== undefined && (
                                      <span
                                        className={`text-[11px] font-black ${
                                          Number(it.variance_value) === 0
                                            ? "text-[#0F4C3A] dark:text-emerald-400"
                                            : Number(it.variance_value) > 0
                                            ? "text-blue-600 dark:text-blue-400"
                                            : "text-rose-600 dark:text-rose-400"
                                        }`}
                                      >
                                        {Number(it.variance_value) > 0 ? "+" : ""}
                                        {formatArNumber(it.variance_value)}
                                      </span>
                                    )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {isUncounted ? (
                                <span className="text-[10px] text-slate-400">—</span>
                              ) : (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      it.counted_via === "mobile_qr"
                                        ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                    }`}
                                  >
                                    {it.counted_via === "mobile_qr" ? (
                                      <>
                                        <Smartphone className="w-2.5 h-2.5" />
                                        QR الهاتف
                                      </>
                                    ) : (
                                      <>
                                        <Monitor className="w-2.5 h-2.5" />
                                        لوحة التحكم
                                      </>
                                    )}
                                  </span>
                                  {it.counted_by_name && (
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {it.counted_by_name}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              {selectedAudit.status !== "in_progress" ? (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-700">
                                  {it.notes || "—"}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  value={it.notes || ""}
                                  placeholder="ملاحظة..."
                                  aria-label={`ملاحظة للصنف ${it.product?.name || ""}`}
                                  onChange={(e) =>
                                    handleUpdateItemField(it.id, { notes: e.target.value })
                                  }
                                  className="w-28 px-2 py-1 text-[11px] bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 print:border-slate-300 print:bg-white print:text-slate-900"
                                />
                              )}
                            </td>
                            {canEditWorksheetProducts && (
                              <td className="py-2 px-3 text-center print:hidden">
                                <button
                                  type="button"
                                  onClick={() => setEditingItem(it)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#133327] hover:bg-slate-100 dark:hover:bg-[#194232] border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-800 dark:text-slate-100"
                                  title="تعديل سريع لكارت الصنف دون فقدان العدّ"
                                >
                                  <Wrench className="w-3 h-3 text-[#0F4C3A] dark:text-emerald-400" />
                                  <span>تعديل</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Financial & Units Summary */}
              <div className="bg-slate-50 dark:bg-[#133327] print:bg-slate-50 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 border border-slate-200 dark:border-slate-700/80 print:border-slate-300 text-xs tabular-nums">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    الأصناف المجرودة
                  </span>
                  <span className="font-black text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {formatArNumber(worksheetCounts.counted)} / {formatArNumber(worksheetCounts.total)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    غير مجرود
                  </span>
                  <span className="font-black text-amber-700 dark:text-amber-300">
                    {formatArNumber(worksheetCounts.uncounted)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    قيمة العجز
                  </span>
                  <span className="font-black text-rose-600 dark:text-rose-400">
                    {selectedAudit.blind_masked
                      ? "—"
                      : `-${formatArNumber(worksheetCounts.shortageVal)} ${currencySymbol}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    قيمة الزيادة
                  </span>
                  <span className="font-black text-blue-600 dark:text-blue-400">
                    {selectedAudit.blind_masked
                      ? "—"
                      : `+${formatArNumber(worksheetCounts.surplusVal)} ${currencySymbol}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    صافي الفارق المالي
                  </span>
                  <span
                    className={`font-black ${
                      selectedAudit.blind_masked
                        ? "text-purple-700 dark:text-purple-300"
                        : worksheetCounts.netVal < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : worksheetCounts.netVal > 0
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-[#0F4C3A] dark:text-emerald-400"
                    }`}
                  >
                    {selectedAudit.blind_masked
                      ? "مخفي (أعمى)"
                      : `${worksheetCounts.netVal > 0 ? "+" : ""}${formatArNumber(worksheetCounts.netVal)} ${currencySymbol}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Unsaved Changes Confirm Bar */}
            {confirmCloseWorksheet && (
              <div
                role="alertdialog"
                aria-label="تأكيد إغلاق ورقة الجرد"
                className="print:hidden mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    لديك ({formatArNumber(dirtyCount)}) صنف بتعديلات غير محفوظة على الخادم (محفوظة مؤقتاً كمسودة بالمتصفح).
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleSaveManualEdits(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] dark:bg-emerald-600 text-white font-bold hover:bg-[#0A3A2C] disabled:opacity-50"
                  >
                    حفظ وإغلاق
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={forceCloseWorksheet}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 disabled:opacity-50"
                  >
                    إغلاق دون حفظ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCloseWorksheet(false)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#133327] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    العودة للعدّ
                  </button>
                </div>
              </div>
            )}

            {/* Match Remaining Inline Confirm Bar */}
            {confirmMatchRemaining && (
              <div
                role="alertdialog"
                aria-label="تأكيد مطابقة الباقي بالدفتري"
                className="print:hidden mt-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-300 dark:border-blue-700 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 font-bold text-blue-900 dark:text-blue-200">
                  <CheckCheck className="w-4 h-4 shrink-0" />
                  <span>
                    هل تريد تسجيل ({formatArNumber(worksheetCounts.uncounted)}) صنف غير مجرود كمطابق للرصيد الدفتري الحالي؟
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleMatchRemaining()}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50"
                  >
                    تأكيد المطابقة
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmMatchRemaining(false)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#133327] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    تراجع
                  </button>
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="print:hidden pt-4 border-t border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2 mt-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={requestCloseWorksheet}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  إغلاق
                </button>
                {selectedAudit.status === "in_progress" && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelReason("");
                      setCancelModalError(null);
                      setCancelTargetAudit(selectedAudit);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950/80 border border-rose-200 dark:border-rose-800/70"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>إلغاء الجلسة</span>
                  </button>
                )}
              </div>

              {selectedAudit.status === "in_progress" && (
                <div className="flex flex-wrap items-center gap-2">
                  {selectedAudit.type === "guided" && worksheetCounts.uncounted > 0 && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setConfirmMatchRemaining(true);
                        setConfirmCloseWorksheet(false);
                        setConfirmRefreshWorksheet(false);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 border border-blue-200 dark:border-blue-800/70 disabled:opacity-50"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>مطابقة الباقي بالدفتري</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting || dirtyCount === 0}
                    onClick={() => void handleSaveManualEdits(false)}
                    className="bg-slate-100 dark:bg-[#133327] hover:bg-slate-200 dark:hover:bg-[#194232] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      حفظ العدّ{dirtyCount > 0 ? ` (${formatArNumber(dirtyCount)})` : ""}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => openCompleteModal(selectedAudit)}
                    className="bg-[#0F4C3A] dark:bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 transition-colors flex items-center gap-2 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>اعتماد وتسوية الأرصدة</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Start Audit Modal */}
      <StartAuditModal
        open={isStartAuditOpen}
        warehouses={warehouses}
        defaultWarehouseId={defaultStartWarehouseId}
        isSubmitting={isSubmitting}
        errorMsg={startModalError}
        onClose={() => {
          setIsStartAuditOpen(false);
          setStartModalError(null);
        }}
        onSubmit={handleStartAuditSubmit}
      />

      {/* Mobile QR Session Modal */}
      <AuditQrModal
        open={Boolean(qrAudit)}
        audit={qrAudit}
        onClose={() => setQrAudit(null)}
        onSessionChanged={() => {
          void fetchAudits();
          if (selectedAudit && qrAudit && selectedAudit.id === qrAudit.id) {
            if (Object.keys(dirtyEntries).length === 0) {
              void fetchAuditDetail(selectedAudit.id, revealBlindCount);
            }
          }
        }}
      />

      {/* Barcode Labels Print Modal */}
      <BarcodeLabelModal
        open={barcodeItems !== null}
        items={barcodeItems ?? []}
        onClose={() => setBarcodeItems(null)}
      />

      {/* Quick Product Edit Drawer */}
      <QuickProductEditDrawer
        open={Boolean(editingItem)}
        auditId={selectedAudit?.id ?? null}
        item={editingItem}
        revealBlind={revealBlindCount}
        onClose={() => setEditingItem(null)}
        onUpdated={(updatedAudit) => {
          setSelectedAudit(updatedAudit);
          setAudits((prev) =>
            prev.map((a) => (a.id === updatedAudit.id ? { ...a, ...updatedAudit } : a))
          );
          showSuccess("تم تحديث كارت الصنف وإعادة احتساب التقييم المالي فوراً");
        }}
      />

      {/* Camera Barcode Scanner */}
      <CameraBarcodeScannerModal
        open={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScan={handleBarcodeScan}
        title="مسح باركود الجرد التراكمي"
        subtitle={
          selectedAudit
            ? `${selectedAudit.audit_number} — ${selectedAudit.warehouse?.name || ""}`
            : undefined
        }
        summary={{
          itemCount: worksheetCounts.counted,
          totalLabel: `تم جرد ${formatArNumber(worksheetCounts.counted)} من ${formatArNumber(worksheetCounts.total)} صنف`,
        }}
      />

      {/* Complete / Settle Confirmation Modal */}
      {completeTargetAudit && (
        <div
          className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              setCompleteTargetAudit(null);
              setCompleteModalError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="complete-audit-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <h3
                id="complete-audit-title"
                className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2"
              >
                <CheckCircle2 className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                <span>
                  اعتماد وتسوية الجلسة{" "}
                  <span dir="ltr" className="font-mono">
                    {completeTargetAudit.audit_number}
                  </span>
                </span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                aria-label="إغلاق النافذة"
                onClick={() => {
                  setCompleteTargetAudit(null);
                  setCompleteModalError(null);
                }}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmComplete} className="space-y-4 text-xs">
              {completeModalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 font-bold text-rose-700 dark:text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{completeModalError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1.5">
                  التعامل مع الأصناف غير المجرودة (
                  <span className="tabular-nums">
                    {formatArNumber(
                      completeTargetAudit.uncounted_items ??
                        Math.max(
                          0,
                          (completeTargetAudit.total_items ?? 0) - completeTargetAudit.counted_items
                        )
                    )}
                  </span>{" "}
                  صنف)
                </label>
                <div className="space-y-2">
                  {[
                    {
                      value: "skip" as const,
                      title: "تخطي غير المجرود (الآمن والافتراضي)",
                      desc: "تعديل الأصناف التي تم عدّها فقط، وترك الباقي بدون تغيير.",
                    },
                    {
                      value: "match_system" as const,
                      title: "مطابقة غير المجرود بالدفتري",
                      desc: "اعتبار الأصناف المتبقية مطابقة لرصيد النظام دون أي فارق.",
                    },
                    {
                      value: "zero" as const,
                      title: "تصفير غير المجرود (جرد شامل فقط)",
                      desc: "تحويل رصيد أي صنف لم يُجرَد إلى صفر! يتطلب تأكيداً صريحاً.",
                    },
                  ].map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                        uncountedPolicy === opt.value
                          ? opt.value === "zero"
                            ? "border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/40"
                            : "border-[#0F4C3A] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                          : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#133327]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="uncounted_policy"
                        checked={uncountedPolicy === opt.value}
                        onChange={() => {
                          setUncountedPolicy(opt.value);
                          setConfirmZeroUncounted(false);
                        }}
                        className="mt-0.5"
                      />
                      <div>
                        <span className="font-black text-slate-900 dark:text-slate-100 block">
                          {opt.title}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {opt.desc}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>

                {uncountedPolicy === "zero" && (
                  <label className="mt-2 flex items-center gap-2 p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmZeroUncounted}
                      onChange={(e) => setConfirmZeroUncounted(e.target.checked)}
                    />
                    <span>أقر وأوافق على تصفير جميع الأصناف غير المجرودة نهائياً</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1.5">
                  طريقة تسوية الأرصدة
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReconcileMode("snapshot")}
                    className={`p-3 rounded-xl border text-right transition-colors ${
                      reconcileMode === "snapshot"
                        ? "border-[#0F4C3A] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-[#0F4C3A] dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#133327]"
                    }`}
                  >
                    <span className="font-black block">تثبيت الرصيد المجرود</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      يصبح الرصيد = العدد الفعلي تماماً
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReconcileMode("delta")}
                    className={`p-3 rounded-xl border text-right transition-colors ${
                      reconcileMode === "delta"
                        ? "border-amber-400 dark:border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#133327]"
                    }`}
                  >
                    <span className="font-black block">تسوية الفارق فقط (Delta)</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      يحفظ المبيعات والمشتريات أثناء الجرد
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateWaste}
                    onChange={(e) => setAutoCreateWaste(e.target.checked)}
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    إنشاء سجلات هالك/فاقد تلقائياً لأصناف العجز
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postAccounting}
                    onChange={(e) => setPostAccounting(e.target.checked)}
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    ترحيل قيد تسوية محاسبي مزدوج تلقائياً (إن كان الدليل مهيأً)
                  </span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                  كلمة مرور المدير (اختياري للتوثيق)
                </label>
                <input
                  type="password"
                  value={managerPassword}
                  onChange={(e) => setManagerPassword(e.target.value)}
                  placeholder="اتركها فارغة أو أدخل كلمة مرورك للتأكيد"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setCompleteTargetAudit(null);
                    setCompleteModalError(null);
                  }}
                  className="px-4 py-2 font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-[#0F4C3A] dark:bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 shadow-sm disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الاعتماد..." : "تأكيد الاعتماد والتسوية"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Audit Modal */}
      {cancelTargetAudit && (
        <div
          className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              setCancelTargetAudit(null);
              setCancelModalError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-audit-title"
            className="bg-white dark:bg-[#0e261d] w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
              <h3
                id="cancel-audit-title"
                className="text-base font-black text-rose-700 dark:text-rose-400 flex items-center gap-2"
              >
                <Ban className="w-5 h-5" />
                <span>
                  إلغاء جلسة الجرد{" "}
                  <span dir="ltr" className="font-mono">
                    {cancelTargetAudit.audit_number}
                  </span>
                </span>
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                aria-label="إغلاق النافذة"
                onClick={() => {
                  setCancelTargetAudit(null);
                  setCancelModalError(null);
                }}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel} className="space-y-4 text-xs">
              {cancelModalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 font-bold text-rose-700 dark:text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cancelModalError}</span>
                </div>
              )}

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                سيؤدي إلغاء الجلسة إلى إبطال جميع رموز الـ QR وجلسات الجوال النشطة فوراً دون تعديل أرصدة المخزن.
              </p>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                  سبب الإلغاء (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="مثال: فتح جلسة جديدة بنطاق مختلف..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-rose-400 dark:focus:border-rose-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setCancelTargetAudit(null);
                    setCancelModalError(null);
                  }}
                  className="px-4 py-2 font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-rose-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-rose-700 disabled:opacity-60"
                >
                  {isSubmitting ? "جاري الإلغاء..." : "تأكيد الإلغاء"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
