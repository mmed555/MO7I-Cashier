"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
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

const SCOPE_LABELS: Record<StockAuditScope | string, string> = {
  all: "كلي",
  category: "قسم",
  location_bin: "رف/ممر",
  manual: "باركود فقط",
  custom: "مخصص",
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
  const [audits, setAudits] = useState<StockAudit[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Active worksheet state
  const [selectedAudit, setSelectedAudit] = useState<StockAudit | null>(null);
  const [revealBlindCount, setRevealBlindCount] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [worksheetFilter, setWorksheetFilter] = useState<WorksheetFilter>("all");
  const [worksheetSearch, setWorksheetSearch] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [scanQty, setScanQty] = useState("1");
  const [isScanning, setIsScanning] = useState(false);
  const [dirtyEntries, setDirtyEntries] = useState<Record<string, AuditDraftEntry>>({});
  const [pendingDraft, setPendingDraft] = useState<AuditDraftPayload | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Modals & drawers
  const [isStartAuditOpen, setIsStartAuditOpen] = useState(false);
  const [qrAudit, setQrAudit] = useState<StockAudit | null>(null);
  const [editingItem, setEditingItem] = useState<StockAuditItem | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // Cancel modal state
  const [cancelTargetAudit, setCancelTargetAudit] = useState<StockAudit | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // Complete / Settle modal state
  const [completeTargetAudit, setCompleteTargetAudit] = useState<StockAudit | null>(null);
  const [uncountedPolicy, setUncountedPolicy] = useState<StockAuditUncountedPolicy>("skip");
  const [confirmZeroUncounted, setConfirmZeroUncounted] = useState(false);
  const [reconcileMode, setReconcileMode] = useState<"snapshot" | "delta">("snapshot");
  const [autoCreateWaste, setAutoCreateWaste] = useState(false);
  const [postAccounting, setPostAccounting] = useState(true);
  const [managerPassword, setManagerPassword] = useState("");

  // Action feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExportingId, setIsExportingId] = useState<number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showSuccess = useCallback((msg: string, ms = 4500) => {
    setErrorMsg(null);
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg((prev) => (prev === msg ? null : prev)), ms);
  }, []);

  const fetchWarehouses = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => null);
      if (data?.status === "success" && Array.isArray(data.data)) {
        setWarehouses(data.data as Warehouse[]);
      }
    } catch {
      setWarehouses([]);
    }
  }, []);

  const fetchAudits = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/inventory/audits`;
      if (statusFilter !== "all") url += `?status=${statusFilter}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => null);
      if (data?.status === "success" && Array.isArray(data.data)) {
        setAudits(data.data as StockAudit[]);
      } else {
        setAudits([]);
      }
    } catch (err) {
      console.error("Error fetching stock audits:", err);
      setAudits([]);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    void fetchAudits();
  }, [fetchAudits]);

  const fetchAuditDetail = useCallback(async (auditId: number, reveal: boolean) => {
    setIsLoadingDetails(true);
    try {
      const qs = reveal ? "?reveal_blind=1" : "";
      const res = await fetch(`${API_BASE}/inventory/audits/${auditId}${qs}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر تحميل تفاصيل جلسة الجرد");
      }
      setSelectedAudit(json.data as StockAudit);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل الجلسة");
    } finally {
      setIsLoadingDetails(false);
    }
  }, []);

  const openAuditDetails = async (aud: StockAudit) => {
    setErrorMsg(null);
    setRevealBlindCount(false);
    setWorksheetFilter("all");
    setWorksheetSearch("");
    setScanInput("");
    setDirtyEntries({});
    setSelectedAudit(aud);

    const saved = readDraft(aud.id);
    setPendingDraft(aud.status === "in_progress" && saved && Object.keys(saved.entries).length > 0 ? saved : null);

    await fetchAuditDetail(aud.id, false);
  };

  const handleToggleRevealBlind = async () => {
    if (!selectedAudit) return;
    const next = !revealBlindCount;
    setRevealBlindCount(next);
    await fetchAuditDetail(selectedAudit.id, next);
  };

  const handleApplyDraft = () => {
    if (!selectedAudit || !pendingDraft) return;
    const entries = pendingDraft.entries;
    const updatedItems = (selectedAudit.items || []).map((it) => {
      const draft = entries[String(it.product_id)];
      if (!draft) return it;
      const newCount = draft.counted_quantity;
      const systemVal = it.system_quantity;
      const isMasked = Boolean(selectedAudit.blind_masked);
      const variance =
        !isMasked && systemVal !== null && newCount !== null
          ? Number((newCount - Number(systemVal)).toFixed(2))
          : null;
      const unitCost = it.unit_cost !== null && it.unit_cost !== undefined ? Number(it.unit_cost) : null;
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
  }) => {
    setErrorMsg(null);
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
      setRevealBlindCount(false);
      setDirtyEntries({});
      setPendingDraft(null);
      setSelectedAudit(json.data as StockAudit);
      showSuccess(json?.message || "تم بدء جلسة الجرد المخزني بنجاح");
      await fetchAudits();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء بدء الجرد");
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
    onlyDirty = false
  ): Promise<StockAudit> => {
    const dirtyIds = Object.keys(dirtyEntries);
    const sourceItems = (audit.items || []).filter((it) => {
      if (onlyDirty && dirtyIds.length > 0) {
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
    const feedback = await handleBarcodeScan(scanInput);
    if (feedback) {
      if (feedback.type === "error") {
        setErrorMsg(feedback.message);
      } else {
        showSuccess(`تم المسح التراكمي: ${feedback.message}`, 3000);
      }
    }
    setScanInput("");
    scanInputRef.current?.focus();
  };

  const handleMatchRemaining = async () => {
    if (!selectedAudit) return;
    setErrorMsg(null);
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
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء المطابقة");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCompleteModal = (audit: StockAudit) => {
    setErrorMsg(null);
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
      setErrorMsg("يرجى تأكيد الموافقة على تصفير الأصناف غير المجرودة قبل المتابعة.");
      return;
    }

    setErrorMsg(null);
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
      if (selectedAudit?.id === completeTargetAudit.id && json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      setCompleteTargetAudit(null);
      showSuccess(json?.message || "تم اعتماد الجرد الفعلي وتسوية الأرصدة بنجاح", 6000);
      await fetchAudits();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء اعتماد الجرد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetAudit) return;
    setErrorMsg(null);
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
      if (selectedAudit?.id === cancelTargetAudit.id && json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      setCancelTargetAudit(null);
      setCancelReason("");
      showSuccess(json?.message || "تم إلغاء الجلسة وإبطال رموز QR المرتبطة بها");
      await fetchAudits();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء إلغاء الجلسة");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCsv = async (audit: StockAudit) => {
    setErrorMsg(null);
    setIsExportingId(audit.id);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/export`, {
        method: "GET",
        headers: getAuthHeaders(),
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
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء التصدير");
    } finally {
      setIsExportingId(null);
    }
  };

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audits.filter((aud) => {
      const matchesSearch =
        !q ||
        aud.audit_number.toLowerCase().includes(q) ||
        (aud.warehouse?.name || "").toLowerCase().includes(q) ||
        (aud.auditor?.name || "").toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || aud.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [audits, search, statusFilter]);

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
      : items.filter((i) => i.counted_quantity !== null && i.variance !== null && Math.abs(Number(i.variance)) < 0.0001).length;
    const variance = isMasked
      ? 0
      : items.filter((i) => i.counted_quantity !== null && i.variance !== null && Math.abs(Number(i.variance)) >= 0.0001).length;
    const shortageVal = isMasked
      ? 0
      : items.reduce((acc, i) => (Number(i.variance_value ?? 0) < 0 ? acc + Math.abs(Number(i.variance_value ?? 0)) : acc), 0);
    const surplusVal = isMasked
      ? 0
      : items.reduce((acc, i) => (Number(i.variance_value ?? 0) > 0 ? acc + Number(i.variance_value ?? 0) : acc), 0);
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

  const totalNetFinancialVariance = useMemo(() => {
    return audits
      .filter((a) => a.status === "completed")
      .reduce((acc, curr) => acc + Number(curr.net_variance_value ?? 0), 0);
  }, [audits]);

  return (
    <div className="space-y-6">
      {feedbackMsg && (
        <div className="print:hidden p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-[#0A3A2C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="print:hidden p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main page content (hidden while printing worksheet) */}
      <div className="space-y-6 print:hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
              <Link href="/admin/inventory" className="hover:text-primary transition-colors">
                المخازن والجرد
              </Link>
              <span>/</span>
              <span className="text-foreground font-bold">الجرد الفعلي والمطابقة</span>
            </div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-primary" />
              <span>الجرد المخزني الفعلي وتسوية الفروقات</span>
            </h2>
            <p className="text-xs text-text-muted mt-1">
              جرد موجه وأعمى، مسح باركود تراكمي، جرد بالهاتف عبر QR مؤقت، وتقييم مالي ومحاسبي للفروقات
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin/inventory"
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-text-muted bg-gray-50 hover:bg-gray-100 transition-all border border-border"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>المؤشرات</span>
            </Link>
            <button
              onClick={() => {
                setErrorMsg(null);
                setIsStartAuditOpen(true);
              }}
              className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>بدء جلسة جرد جديدة</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-text-muted font-medium">جلسات الجرد المنفذة</p>
              <p className="text-2xl font-black text-foreground mt-1">{formatArNumber(audits.length)}</p>
              <span className="text-[11px] text-text-muted">جلسة تدقيق مسجلة</span>
            </div>
            <div className="p-3 bg-primary/10 text-primary rounded-xl">
              <FileCheck2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-text-muted font-medium">جلسات قيد التنفيذ</p>
              <p className="text-2xl font-black text-amber-600 mt-1">
                {formatArNumber(audits.filter((a) => a.status === "in_progress").length)}
              </p>
              <span className="text-[11px] text-amber-600 font-semibold">مفتوحة للعدّ والمطابقة</span>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <RotateCcw className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-text-muted font-medium">جلسات معتمدة ومسواة</p>
              <p className="text-2xl font-black text-primary mt-1">
                {formatArNumber(audits.filter((a) => a.status === "completed").length)}
              </p>
              <span className="text-[11px] text-primary font-semibold">تم تحديث المخزن والكتالوج</span>
            </div>
            <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-text-muted font-medium">صافي الأثر المالي (المعتمدة)</p>
              <p
                className={`text-2xl font-black mt-1 ${
                  totalNetFinancialVariance < 0
                    ? "text-rose-600"
                    : totalNetFinancialVariance > 0
                    ? "text-blue-600"
                    : "text-primary"
                }`}
              >
                {totalNetFinancialVariance > 0 ? "+" : ""}
                {formatArNumber(totalNetFinancialVariance)}
              </p>
              <span className="text-[11px] text-text-muted">بتكلفة الشراء للجرد المعتمد</span>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <Calculator className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Filter and Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="بحث برقم الجلسة، اسم المخزن، أو المدقق..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Filter className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-xs text-text-muted">الحالة:</span>
            {[
              { id: "all", label: "الكل" },
              { id: "in_progress", label: "قيد التنفيذ" },
              { id: "completed", label: "مكتمل ومسوى" },
              { id: "cancelled", label: "ملغى" },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  statusFilter === st.id
                    ? "bg-primary text-white shadow-sm"
                    : "bg-gray-50 text-text-muted hover:bg-gray-100"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Audits Table */}
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[880px]">
              <thead>
                <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                  <th className="py-3 px-4 font-bold">رقم الجلسة</th>
                  <th className="py-3 px-4 font-bold">المستودع</th>
                  <th className="py-3 px-4 font-bold">النوع / النطاق</th>
                  <th className="py-3 px-4 font-bold">التقدم والجوال</th>
                  <th className="py-3 px-4 font-bold text-center">إجمالي الفارق</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4">
                      <Skeleton className="h-8 w-full mb-2" />
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ) : filteredAudits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-text-muted">
                      <FileCheck2 className="w-10 h-10 text-border mx-auto mb-2" />
                      <p className="font-bold">لا توجد عمليات جرد مسجلة</p>
                    </td>
                  </tr>
                ) : (
                  filteredAudits.map((aud) => {
                    const total = aud.total_items ?? 0;
                    const counted = aud.counted_items ?? 0;
                    const pct = total > 0 ? Math.min(100, Math.round((counted / total) * 100)) : 0;
                    const isBlindOpen = aud.type === "blind" && aud.status !== "completed";

                    return (
                      <tr key={aud.id} className="hover:bg-gray-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-foreground">{aud.audit_number}</span>
                          <span className="block text-[10px] text-text-muted">
                            {formatArDate(aud.created_at, true)}
                          </span>
                          {aud.auditor?.name && (
                            <span className="block text-[10px] text-text-muted">
                              المدقق: {aud.auditor.name}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-foreground">{aud.warehouse?.name || "—"}</span>
                          <span className="block text-[10px] text-text-muted">
                            كود: {aud.warehouse?.code || "—"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                aud.type === "guided"
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-purple-50 text-purple-700"
                              }`}
                            >
                              {aud.type === "guided" ? "موجه" : "أعمى"}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
                              {SCOPE_LABELS[aud.scope || "all"] || "كلي"}
                              {aud.scope_value ? `: ${aud.scope_value}` : ""}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 min-w-[160px]">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-bold text-foreground">
                              {formatArNumber(counted)} / {formatArNumber(total)}
                            </span>
                            <span className="text-text-muted">{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {(aud.active_mobile_sessions_count ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Smartphone className="w-3 h-3" />
                              {formatArNumber(aud.active_mobile_sessions_count ?? 0)} جلسة QR نشطة
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-black">
                          {isBlindOpen ? (
                            <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                              سري (أعمى)
                            </span>
                          ) : (
                            <div>
                              <span
                                className={
                                  Number(aud.total_variance ?? 0) === 0
                                    ? "text-primary"
                                    : Number(aud.total_variance ?? 0) > 0
                                    ? "text-blue-600"
                                    : "text-rose-600"
                                }
                              >
                                {Number(aud.total_variance ?? 0) > 0
                                  ? `+${formatArNumber(aud.total_variance ?? 0)}`
                                  : formatArNumber(aud.total_variance ?? 0)}{" "}
                                وحدة
                              </span>
                              {aud.net_variance_value !== null &&
                                aud.net_variance_value !== undefined && (
                                  <span className="block text-[10px] font-semibold text-text-muted mt-0.5">
                                    {Number(aud.net_variance_value) > 0 ? "+" : ""}
                                    {formatArNumber(aud.net_variance_value)} مالي
                                  </span>
                                )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                              aud.status === "completed"
                                ? "bg-[#ECFDF5] text-[#0A3A2C] border-[#BBF7D0]"
                                : aud.status === "cancelled"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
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
                              onClick={() => openAuditDetails(aud)}
                              className="flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-text-muted hover:text-foreground px-2.5 py-1 rounded-lg text-[11px] font-bold border border-border transition-all"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>فتح</span>
                            </button>

                            {aud.status === "in_progress" && (
                              <>
                                <button
                                  onClick={() => setQrAudit(aud)}
                                  className="flex items-center gap-1 bg-purple-50 hover:bg-purple-100 text-purple-700 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-purple-200 transition-all"
                                  title="إنشاء رمز QR مؤقت للجرد بالهاتف"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>QR</span>
                                </button>
                                <button
                                  onClick={() => openCompleteModal(aud)}
                                  disabled={isSubmitting}
                                  className="flex items-center gap-1 bg-primary text-white hover:bg-primary/90 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-sm transition-all disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>تسوية</span>
                                </button>
                              </>
                            )}

                            <button
                              onClick={() => handleExportCsv(aud)}
                              disabled={isExportingId === aud.id}
                              className="flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-text-muted hover:text-foreground px-2 py-1 rounded-lg text-[11px] font-bold border border-border transition-all disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 print:static print:bg-white print:p-0 print:block">
          <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl border border-border p-4 sm:p-6 max-h-[94vh] flex flex-col print:max-h-none print:shadow-none print:border-0 print:p-0">
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border mb-3">
              <div>
                <h3 className="text-base font-black text-foreground flex flex-wrap items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-primary" />
                  <span>
                    {selectedAudit.audit_number} — {selectedAudit.warehouse?.name}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      selectedAudit.type === "guided"
                        ? "bg-blue-50 text-blue-700"
                        : "bg-purple-50 text-purple-700"
                    }`}
                  >
                    {selectedAudit.type === "guided" ? "موجه" : "أعمى"}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
                    نطاق: {SCOPE_LABELS[selectedAudit.scope || "all"] || "كلي"}
                    {selectedAudit.scope_value ? ` (${selectedAudit.scope_value})` : ""}
                  </span>
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">
                  المدقق: {selectedAudit.auditor?.name || "غير محدد"} | تاريخ البدء:{" "}
                  {formatArDate(selectedAudit.created_at, true)}
                  {selectedAudit.journal_entry_id && (
                    <span className="mr-2 text-primary font-bold">
                      | قيد محاسبي رقم #{selectedAudit.journal_entry_id}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {selectedAudit.type === "blind" && selectedAudit.status !== "completed" && (
                  <button
                    type="button"
                    onClick={handleToggleRevealBlind}
                    disabled={isLoadingDetails}
                    className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-xl border border-purple-200 transition-all"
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
                    className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-xl border border-emerald-200 transition-all"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>جرد بالهاتف (QR)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleExportCsv(selectedAudit)}
                  disabled={isExportingId === selectedAudit.id}
                  className="flex items-center gap-1.5 text-xs font-bold text-foreground bg-gray-50 hover:bg-gray-100 px-3 py-1.5 rounded-xl border border-border transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 text-xs font-bold text-foreground bg-gray-50 hover:bg-gray-100 px-3 py-1.5 rounded-xl border border-border transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAudit(null)}
                  className="text-text-muted hover:text-foreground p-1.5 rounded-lg hover:bg-gray-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Draft Recovery Banner */}
            {pendingDraft && (
              <div className="print:hidden mb-3 p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-blue-800 font-bold">
                  <History className="w-4 h-4 shrink-0" />
                  <span>
                    توجد مسودة عدّ محلية غير محفوظة ({Object.keys(pendingDraft.entries).length} صنف) من{" "}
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
                    className="px-3 py-1 rounded-lg bg-white text-blue-700 border border-blue-200 font-bold hover:bg-blue-100"
                  >
                    تجاهل
                  </button>
                </div>
              </div>
            )}

            {/* Live Movement Warning Banner */}
            {!selectedAudit.blind_masked && (selectedAudit.movement_warning_count ?? 0) > 0 && (
              <div className="print:hidden mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  تنبيه حركة أثناء الجرد: تغيّر الرصيد الفعلي لـ{" "}
                  {formatArNumber(selectedAudit.movement_warning_count ?? 0)} صنف منذ بدء الجلسة (مبيعات/مشتريات/تحويلات). عند الاعتماد يُنصح باختيار وضع تسوية «الفارق فقط (Delta)».
                </span>
              </div>
            )}

            {/* Scan Bar + Filters */}
            <div className="print:hidden mb-3 space-y-2.5">
              {selectedAudit.status === "in_progress" && (
                <form
                  onSubmit={handleScanFormSubmit}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-gray-50 p-2.5 rounded-xl border border-border"
                >
                  <div className="relative flex-1">
                    <ScanLine className="w-4 h-4 text-primary absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={scanInputRef}
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder="امسح الباركود (الأساسي أو الفرعي/الكرتون) واضغط Enter للعدّ التراكمي..."
                      className="w-full pl-3 pr-9 py-2 text-xs bg-white border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-white border border-border rounded-xl px-2 py-1">
                      <span className="text-[11px] text-text-muted font-bold">الكمية:</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={scanQty}
                        onChange={(e) => setScanQty(e.target.value)}
                        className="w-14 text-center text-xs font-black focus:outline-none text-foreground"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isScanning || !scanInput.trim()}
                      className="px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 disabled:opacity-50"
                    >
                      {isScanning ? "..." : "إضافة +"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCameraOpen(true)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-border text-xs font-bold text-foreground hover:bg-gray-100"
                    >
                      <Camera className="w-4 h-4 text-primary" />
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
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all ${
                        worksheetFilter === tab.id
                          ? "bg-primary text-white"
                          : "bg-gray-100 text-text-muted hover:bg-gray-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={worksheetSearch}
                    onChange={(e) => setWorksheetSearch(e.target.value)}
                    placeholder="فلترة بالاسم، الباركود، القسم..."
                    className="w-full pl-2.5 pr-8 py-1.5 text-[11px] bg-gray-50 border border-border rounded-lg focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
              </div>
            </div>

            {/* Counting Worksheet Table */}
            <div className="overflow-y-auto flex-1 space-y-3 print:overflow-visible">
              <div className="overflow-x-auto border border-border rounded-xl print:overflow-visible">
                <table className="w-full min-w-[920px] text-right text-xs">
                  <thead className="sticky top-0 bg-gray-50 z-10 print:static">
                    <tr className="text-text-muted border-b border-border">
                      <th className="py-2.5 px-3 font-bold">الصنف</th>
                      <th className="py-2.5 px-3 font-bold">الباركود</th>
                      <th className="py-2.5 px-3 font-bold text-center">الرصيد الدفتري</th>
                      <th className="py-2.5 px-3 font-bold text-center">العدد الفعلي</th>
                      <th className="py-2.5 px-3 font-bold text-center">الفارق</th>
                      <th className="py-2.5 px-3 font-bold text-center">التكلفة / القيمة</th>
                      <th className="py-2.5 px-3 font-bold text-center">المصدر / العدّاد</th>
                      <th className="py-2.5 px-3 font-bold">ملاحظات</th>
                      <th className="py-2.5 px-3 font-bold text-center print:hidden">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isLoadingDetails ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-text-muted">
                          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                          <span>جاري تحديث بيانات الجلسة من الخادم...</span>
                        </td>
                      </tr>
                    ) : worksheetItems.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-text-muted font-semibold">
                          لا توجد أصناف مطابقة للفلتر الحالي.
                        </td>
                      </tr>
                    ) : (
                      worksheetItems.map((it) => {
                        const isMasked = Boolean(selectedAudit.blind_masked);
                        const unit = it.product?.unit || "قطعة";
                        const isUncounted = it.counted_quantity === null;
                        const varianceNum = it.variance === null ? null : Number(it.variance);

                        return (
                          <tr
                            key={it.id}
                            className={`hover:bg-gray-50/70 ${
                              !isUncounted && !isMasked && varianceNum !== null && varianceNum !== 0
                                ? varianceNum < 0
                                  ? "bg-rose-50/25"
                                  : "bg-blue-50/25"
                                : ""
                            }`}
                          >
                            <td className="py-2 px-3">
                              <span className="font-bold text-foreground block">
                                {it.product?.name || "صنف"}
                              </span>
                              <span className="text-[10px] text-text-muted">
                                {[it.product?.category, it.location_bin ? `رف: ${it.location_bin}` : null]
                                  .filter(Boolean)
                                  .join(" • ") || "—"}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-text-muted">
                              {it.product?.barcode || "—"}
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-foreground">
                              {isMasked ? (
                                <span className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                                  مخفي (أعمى)
                                </span>
                              ) : (
                                <div>
                                  <span>
                                    {formatArNumber(it.system_quantity ?? 0)} {unit}
                                  </span>
                                  {it.has_movement_since_start && (
                                    <span
                                      className="block text-[10px] text-amber-700 font-bold"
                                      title="حدثت حركة بيع/شراء/تحويل على هذا الصنف منذ بدء الجرد"
                                    >
                                      حركة حية ({formatArNumber(it.live_system_quantity ?? it.system_quantity ?? 0)})
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {selectedAudit.status !== "in_progress" ? (
                                <span className="font-black text-foreground">
                                  {isUncounted ? (
                                    <span className="text-text-muted font-normal">غير مجرود</span>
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
                                  value={it.counted_quantity === null ? "" : String(it.counted_quantity)}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    handleUpdateItemField(it.id, {
                                      counted_quantity: val === "" ? null : Math.max(0, parseFloat(val) || 0),
                                    });
                                  }}
                                  className="w-20 px-2 py-1 text-center font-black bg-gray-50 border border-border rounded-lg text-foreground focus:outline-none focus:border-primary"
                                />
                              )}
                            </td>
                            <td className="py-2 px-3 text-center font-black">
                              {isMasked || isUncounted || varianceNum === null ? (
                                <span className="text-text-muted">—</span>
                              ) : (
                                <span
                                  className={
                                    varianceNum === 0
                                      ? "text-primary"
                                      : varianceNum > 0
                                      ? "text-blue-600"
                                      : "text-rose-600"
                                  }
                                >
                                  {varianceNum > 0 ? `+${formatArNumber(varianceNum)}` : formatArNumber(varianceNum)}{" "}
                                  {unit}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {isMasked ? (
                                <span className="text-text-muted">—</span>
                              ) : (
                                <div>
                                  <span className="block text-[10px] text-text-muted">
                                    تكلفة: {formatArNumber(it.unit_cost ?? 0)}
                                  </span>
                                  {!isUncounted && it.variance_value !== null && it.variance_value !== undefined && (
                                    <span
                                      className={`text-[11px] font-black ${
                                        Number(it.variance_value) === 0
                                          ? "text-primary"
                                          : Number(it.variance_value) > 0
                                          ? "text-blue-600"
                                          : "text-rose-600"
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
                                <span className="text-[10px] text-text-muted">—</span>
                              ) : (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      it.counted_via === "mobile_qr"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-gray-100 text-gray-700"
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
                                    <span className="text-[10px] text-text-muted">{it.counted_by_name}</span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              {selectedAudit.status !== "in_progress" ? (
                                <span className="text-[11px] text-text-muted">{it.notes || "—"}</span>
                              ) : (
                                <input
                                  type="text"
                                  value={it.notes || ""}
                                  placeholder="ملاحظة..."
                                  onChange={(e) =>
                                    handleUpdateItemField(it.id, { notes: e.target.value })
                                  }
                                  className="w-28 px-2 py-1 text-[11px] bg-gray-50 border border-border rounded-lg focus:outline-none focus:border-primary text-foreground"
                                />
                              )}
                            </td>
                            <td className="py-2 px-3 text-center print:hidden">
                              <button
                                type="button"
                                onClick={() => setEditingItem(it)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 hover:bg-gray-100 border border-border text-[10px] font-bold text-foreground"
                                title="تعديل سريع لكارت الصنف دون فقدان العدّ"
                              >
                                <Wrench className="w-3 h-3 text-primary" />
                                <span>تعديل</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Financial & Units Summary */}
              <div className="bg-gray-50 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 border border-border/60 text-xs">
                <div>
                  <span className="text-[10px] text-text-muted block">الأصناف المجرودة</span>
                  <span className="font-black text-foreground">
                    {formatArNumber(worksheetCounts.counted)} / {formatArNumber(worksheetCounts.total)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">غير مجرود</span>
                  <span className="font-black text-amber-700">
                    {formatArNumber(worksheetCounts.uncounted)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">قيمة العجز</span>
                  <span className="font-black text-rose-600">
                    {selectedAudit.blind_masked ? "—" : `-${formatArNumber(worksheetCounts.shortageVal)}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">قيمة الزيادة</span>
                  <span className="font-black text-blue-600">
                    {selectedAudit.blind_masked ? "—" : `+${formatArNumber(worksheetCounts.surplusVal)}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">صافي الفارق المالي</span>
                  <span
                    className={`font-black ${
                      selectedAudit.blind_masked
                        ? "text-purple-700"
                        : worksheetCounts.netVal < 0
                        ? "text-rose-600"
                        : worksheetCounts.netVal > 0
                        ? "text-blue-600"
                        : "text-primary"
                    }`}
                  >
                    {selectedAudit.blind_masked
                      ? "مخفي (أعمى)"
                      : `${worksheetCounts.netVal > 0 ? "+" : ""}${formatArNumber(worksheetCounts.netVal)}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="print:hidden pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 mt-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedAudit(null)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إغلاق
                </button>
                {selectedAudit.status === "in_progress" && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelReason("");
                      setCancelTargetAudit(selectedAudit);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200"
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
                      onClick={handleMatchRemaining}
                      className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>مطابقة الباقي بالدفتري</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={async () => {
                      setErrorMsg(null);
                      setIsSubmitting(true);
                      try {
                        await handleSaveAuditCounts(selectedAudit, false);
                        showSuccess("تم حفظ أرقام العد الفعلي بنجاح");
                        await fetchAudits();
                      } catch (err: unknown) {
                        setErrorMsg(err instanceof Error ? err.message : "تعذر حفظ أرقام الجرد");
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                    className="bg-gray-100 hover:bg-gray-200 text-foreground px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      حفظ العدّ
                      {Object.keys(dirtyEntries).length > 0
                        ? ` (${Object.keys(dirtyEntries).length})`
                        : ""}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => openCompleteModal(selectedAudit)}
                    className="bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all flex items-center gap-2 disabled:opacity-60"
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
        defaultWarehouseId={warehouses[0] ? String(warehouses[0].id) : ""}
        isSubmitting={isSubmitting}
        onClose={() => setIsStartAuditOpen(false)}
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
            void fetchAuditDetail(selectedAudit.id, revealBlindCount);
          }
        }}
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
        <div className="fixed inset-0 z-[65] bg-black/50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-primary" />
                <span>اعتماد وتسوية الجلسة {completeTargetAudit.audit_number}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCompleteTargetAudit(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmComplete} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-foreground mb-1.5">
                  التعامل مع الأصناف غير المجرودة ({formatArNumber(completeTargetAudit.uncounted_items ?? Math.max(0, (completeTargetAudit.total_items ?? 0) - completeTargetAudit.counted_items))} صنف)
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
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                        uncountedPolicy === opt.value
                          ? opt.value === "zero"
                            ? "border-rose-400 bg-rose-50"
                            : "border-primary bg-primary/5"
                          : "border-border hover:bg-gray-50"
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
                        <span className="font-black text-foreground block">{opt.title}</span>
                        <span className="text-[11px] text-text-muted">{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>

                {uncountedPolicy === "zero" && (
                  <label className="mt-2 flex items-center gap-2 p-2.5 rounded-xl bg-rose-100 text-rose-800 font-bold cursor-pointer">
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
                <label className="block font-bold text-foreground mb-1.5">طريقة تسوية الأرصدة</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReconcileMode("snapshot")}
                    className={`p-3 rounded-xl border text-right transition-all ${
                      reconcileMode === "snapshot"
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-text-muted"
                    }`}
                  >
                    <span className="font-black block">تثبيت الرصيد المجرود</span>
                    <span className="text-[10px] text-text-muted block">
                      يصبح الرصيد = العدد الفعلي تماماً
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReconcileMode("delta")}
                    className={`p-3 rounded-xl border text-right transition-all ${
                      reconcileMode === "delta"
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : "border-border text-text-muted"
                    }`}
                  >
                    <span className="font-black block">تسوية الفارق فقط (Delta)</span>
                    <span className="text-[10px] text-text-muted block">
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
                  <span className="font-bold text-foreground">
                    إنشاء سجلات هالك/فاقد تلقائياً لأصناف العجز
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postAccounting}
                    onChange={(e) => setPostAccounting(e.target.checked)}
                  />
                  <span className="font-bold text-foreground">
                    ترحيل قيد تسوية محاسبي مزدوج تلقائياً (إن كان الدليل مهيأً)
                  </span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  كلمة مرور المدير (اختياري للتوثيق)
                </label>
                <input
                  type="password"
                  value={managerPassword}
                  onChange={(e) => setManagerPassword(e.target.value)}
                  placeholder="اتركها فارغة أو أدخل كلمة مرورك للتأكيد"
                  className="w-full px-3 py-2 bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCompleteTargetAudit(null)}
                  className="px-4 py-2 font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold hover:bg-primary/90 shadow-md shadow-primary/20 disabled:opacity-60"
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
        <div className="fixed inset-0 z-[65] bg-black/50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-border p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-rose-700 flex items-center gap-2">
                <Ban className="w-5 h-5" />
                <span>إلغاء جلسة الجرد {cancelTargetAudit.audit_number}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCancelTargetAudit(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel} className="space-y-4 text-xs">
              <p className="text-text-muted leading-relaxed">
                سيؤدي إلغاء الجلسة إلى إبطال جميع رموز الـ QR وجلسات الجوال النشطة فوراً دون تعديل أرصدة المخزن.
              </p>

              <div>
                <label className="block font-bold text-foreground mb-1">سبب الإلغاء (اختياري)</label>
                <textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="مثال: فتح جلسة جديدة بنطاق مختلف..."
                  className="w-full px-3 py-2 bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-rose-400 text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCancelTargetAudit(null)}
                  className="px-4 py-2 font-bold text-text-muted hover:text-foreground"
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
