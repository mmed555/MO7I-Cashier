import { useMemo, type FormEvent } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type {
  PosDrawerSummary,
  PosShiftSummary,
  PosToastItem,
} from "@/lib/pos-helpers";

interface CurrencyDenomItem {
  val: string;
}

interface UsePosDrawerActionsParams {
  drawerStatus: PosDrawerSummary | null;
  currentShift: PosShiftSummary | null;
  currencyDenoms: CurrencyDenomItem[];
  drawerOpenReason: string;
  drawerOpenNotes: string;
  drawerOpenPin: string;
  safeDropAmount: string;
  safeDropNotes: string;
  denominations: Record<string, number>;
  setDrawerOpenSubmitting: (value: boolean) => void;
  setDrawerOpenModalOpen: (value: boolean) => void;
  setDrawerOpenNotes: (value: string) => void;
  setDrawerOpenPin: (value: string) => void;
  setSafeDropSubmitting: (value: boolean) => void;
  setSafeDropModalOpen: (value: boolean) => void;
  setSafeDropAmount: (value: string) => void;
  setSafeDropNotes: (value: string) => void;
  setChangeRequestSubmitting: (value: boolean) => void;
  setChangeRequestModalOpen: (value: boolean) => void;
  setDenominations: (value: Record<string, number>) => void;
  fetchDrawerStatus: () => Promise<void>;
  pushToast: (toast: Omit<PosToastItem, "id">, durationMs?: number) => void;
  focusBarcodeInput: () => void;
}

export function usePosDrawerActions({
  drawerStatus,
  currentShift,
  currencyDenoms,
  drawerOpenReason,
  drawerOpenNotes,
  drawerOpenPin,
  safeDropAmount,
  safeDropNotes,
  denominations,
  setDrawerOpenSubmitting,
  setDrawerOpenModalOpen,
  setDrawerOpenNotes,
  setDrawerOpenPin,
  setSafeDropSubmitting,
  setSafeDropModalOpen,
  setSafeDropAmount,
  setSafeDropNotes,
  setChangeRequestSubmitting,
  setChangeRequestModalOpen,
  setDenominations,
  fetchDrawerStatus,
  pushToast,
  focusBarcodeInput,
}: UsePosDrawerActionsParams) {
  const submitDrawerOpen = async (e: FormEvent) => {
    e.preventDefault();
    if (!drawerStatus?.safe?.id) {
      pushToast({
        variant: "warning",
        title: "لم يتم العثور على درج كاشير نشط",
      });
      return;
    }
    setDrawerOpenSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/open-log`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          safe_id: drawerStatus.safe.id,
          reason: drawerOpenReason,
          reason_notes: drawerOpenNotes,
          pin: drawerOpenPin.trim() || undefined,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDrawerOpenModalOpen(false);
        setDrawerOpenNotes("");
        setDrawerOpenPin("");
        pushToast({
          variant: "success",
          title: "تم إرسال إشارة فتح الدرج وتوثيق العملية بنجاح",
        });
        focusBarcodeInput();
      } else {
        pushToast({
          variant: "error",
          title: data.message || "فشل تسجيل فتح الدرج",
        });
      }
    } catch {
      pushToast({
        variant: "error",
        title: "حدث خطأ أثناء الاتصال بالخادم",
      });
    } finally {
      setDrawerOpenSubmitting(false);
    }
  };

  const submitSafeDrop = async (e: FormEvent) => {
    e.preventDefault();
    const amountNum = Number.parseFloat(safeDropAmount);
    if (!amountNum || amountNum <= 0) {
      pushToast({
        variant: "warning",
        title: "يرجى إدخال مبلغ صحيح للإخلاء",
      });
      return;
    }
    setSafeDropSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/safe-drop`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_safe_id: drawerStatus?.safe?.id ?? null,
          to_safe_id: drawerStatus?.main_vault?.id || null,
          amount: amountNum,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
          notes: safeDropNotes || "إخلاء نقدية أمان (Safe-Drop)",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSafeDropModalOpen(false);
        setSafeDropAmount("");
        setSafeDropNotes("");
        void fetchDrawerStatus();
        pushToast({
          variant: "success",
          title: data.message || "تم إخلاء النقدية بنجاح",
        });
        focusBarcodeInput();
      } else {
        pushToast({
          variant: "error",
          title: data.message || "فشل إخلاء النقدية",
        });
      }
    } catch {
      pushToast({
        variant: "error",
        title: "تعذر الاتصال بالخادم لتنفيذ الإخلاء",
      });
    } finally {
      setSafeDropSubmitting(false);
    }
  };

  const totalChangeRequested = useMemo(
    () =>
      Object.entries(denominations).reduce(
        (sum, [val, count]) => sum + Number.parseFloat(val) * count,
        0,
      ),
    [denominations],
  );

  const submitChangeRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (totalChangeRequested <= 0) {
      pushToast({
        variant: "warning",
        title: "اختر فئة نقدية واحدة على الأقل لطلب الفكة",
      });
      return;
    }
    setChangeRequestSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/change-requests`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          to_safe_id: drawerStatus?.safe?.id ?? null,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
          denominations_breakdown: denominations,
          total_amount: totalChangeRequested,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setChangeRequestModalOpen(false);
        setDenominations(Object.fromEntries(currencyDenoms.map((d) => [d.val, 0])));
        void fetchDrawerStatus();
        pushToast({
          variant: "success",
          title: "تم إرسال طلب الفكة إلى المشرف بنجاح",
        });
        focusBarcodeInput();
      } else {
        pushToast({
          variant: "error",
          title: data.message || "فشل إرسال طلب الفكة",
        });
      }
    } catch {
      pushToast({
        variant: "error",
        title: "حدث خطأ أثناء إرسال طلب الفكة",
      });
    } finally {
      setChangeRequestSubmitting(false);
    }
  };

  return {
    submitDrawerOpen,
    submitSafeDrop,
    totalChangeRequested,
    submitChangeRequest,
  };
}
