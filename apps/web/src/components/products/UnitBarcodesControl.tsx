"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Barcode,
  CheckCircle2,
  Loader2,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

export interface UnitBarcodeItem {
  id?: number;
  barcode: string;
  type: "manufacturer" | "carton" | "internal" | "alias";
  is_primary?: boolean;
}

export interface UnitBarcodesControlProps {
  primaryBarcode: string;
  onPrimaryChange: (value: string) => void;
  barcodes?: UnitBarcodeItem[];
  onBarcodesChange?: (barcodes: UnitBarcodeItem[]) => void;
  unitId?: number | null;
  defaultType?: "manufacturer" | "carton" | "internal" | "alias";
  placeholder?: string;
  className?: string;
}

interface BarcodeCheckResponse {
  status?: string;
  available?: boolean;
  conflict?: {
    barcode_id?: number;
    product_id?: number | null;
    product_name?: string;
    unit_id?: number;
    unit_name?: string;
    barcode_type?: string;
  } | null;
}

const BARCODE_TYPE_LABELS: Record<UnitBarcodeItem["type"], string> = {
  manufacturer: "مصنّع",
  carton: "كرتونة",
  internal: "داخلي",
  alias: "بديل",
};

const BARCODE_TYPE_BADGE_CLASSES: Record<UnitBarcodeItem["type"], string> = {
  manufacturer: "bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]",
  carton: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  internal: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  alias: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
};

function formatConflictText(conflict: BarcodeCheckResponse["conflict"]): string {
  if (!conflict) return "هذا الباركود مستخدم بالفعل لمنتج آخر.";
  const productName = (conflict.product_name || "").trim();
  const unitName = (conflict.unit_name || "").trim();
  if (productName && unitName) {
    return `مستخدم بالفعل في: ${productName} (${unitName})`;
  }
  if (productName) {
    return `مستخدم بالفعل في: ${productName}`;
  }
  if (unitName) {
    return `مستخدم بالفعل في وحدة: ${unitName}`;
  }
  return "هذا الباركود مستخدم بالفعل لمنتج آخر.";
}

function normalizeBarcodes(
  primaryBarcode: string,
  list: UnitBarcodeItem[],
  defaultType: UnitBarcodeItem["type"]
): UnitBarcodeItem[] {
  const trimmedPrimary = primaryBarcode.trim();
  const extras = list.filter(
    (item) =>
      item.barcode.trim() !== "" &&
      !item.is_primary &&
      item.barcode.trim() !== trimmedPrimary
  );

  const existingPrimary = list.find((item) => item.is_primary);
  const result: UnitBarcodeItem[] = [];

  if (trimmedPrimary) {
    result.push({
      id: existingPrimary && existingPrimary.barcode.trim() === trimmedPrimary ? existingPrimary.id : undefined,
      barcode: trimmedPrimary,
      type: existingPrimary?.type ?? defaultType,
      is_primary: true,
    });
  }

  for (const extra of extras) {
    const code = extra.barcode.trim();
    if (result.some((r) => r.barcode === code)) continue;
    result.push({
      id: extra.id,
      barcode: code,
      type: extra.type || "alias",
      is_primary: false,
    });
  }

  return result;
}

export default function UnitBarcodesControl({
  primaryBarcode,
  onPrimaryChange,
  barcodes = [],
  onBarcodesChange,
  unitId = null,
  defaultType = "manufacturer",
  placeholder = "امسح أو اكتب الباركود...",
  className = "",
}: UnitBarcodesControlProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const checkSeqRef = useRef(0);
  const aliasInputRef = useRef<HTMLInputElement | null>(null);

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [checkState, setCheckState] = useState<"idle" | "checking" | "available" | "conflict">("idle");
  const [conflictMsg, setConflictMsg] = useState("");

  // New alias barcode input inside popover
  const [newBarcode, setNewBarcode] = useState("");
  const [newType, setNewType] = useState<UnitBarcodeItem["type"]>(
    primaryBarcode.trim() ? "alias" : defaultType
  );
  const [addError, setAddError] = useState("");
  const [isCheckingNew, setIsCheckingNew] = useState(false);

  const normalizedList = useMemo(
    () => normalizeBarcodes(primaryBarcode, barcodes, defaultType),
    [primaryBarcode, barcodes, defaultType]
  );

  const extraBarcodes = useMemo(
    () => normalizedList.filter((item) => !item.is_primary),
    [normalizedList]
  );

  const primaryType = useMemo(() => {
    const existingPrimary = barcodes.find((item) => item.is_primary);
    return existingPrimary?.type ?? defaultType;
  }, [barcodes, defaultType]);

  // Debounced live uniqueness check for primary barcode
  useEffect(() => {
    const trimmed = primaryBarcode.trim();
    if (!trimmed) {
      setCheckState("idle");
      setConflictMsg("");
      return;
    }

    // Intra-unit duplicate check against extra barcodes
    const localDup = barcodes.find(
      (item) => !item.is_primary && item.barcode.trim() === trimmed
    );
    if (localDup) {
      setCheckState("conflict");
      setConflictMsg("هذا الباركود مضاف بالفعل كباركود بديل لنفس الوحدة.");
      return;
    }

    const seq = ++checkSeqRef.current;
    setCheckState("checking");
    setConflictMsg("");

    const timer = window.setTimeout(() => {
      const params: Record<string, string | number | undefined> = {
        barcode: trimmed,
        ignore_unit_id: unitId ?? undefined,
      };
      apiFetch<BarcodeCheckResponse>("/api/barcodes/check", {
        method: "GET",
        params,
      })
        .then((res) => {
          if (seq !== checkSeqRef.current) return;
          if (res?.available === false) {
            setCheckState("conflict");
            setConflictMsg(formatConflictText(res.conflict));
          } else {
            setCheckState("available");
            setConflictMsg("");
          }
        })
        .catch(() => {
          if (seq !== checkSeqRef.current) return;
          setCheckState("idle");
          setConflictMsg("");
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [primaryBarcode, unitId, barcodes]);

  useEffect(() => {
    if (!popoverOpen) return;
    setNewType(primaryBarcode.trim() ? "alias" : defaultType);
    setAddError("");
    const timer = window.setTimeout(() => aliasInputRef.current?.focus(), 40);
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen, primaryBarcode, defaultType]);

  const handlePrimaryInputChange = (val: string) => {
    onPrimaryChange(val);
    if (onBarcodesChange) {
      onBarcodesChange(normalizeBarcodes(val, barcodes, primaryType));
    }
  };

  const handleAddAlias = async () => {
    const code = newBarcode.trim();
    if (!code) {
      setAddError("أدخل قيمة الباركود أولاً.");
      return;
    }

    if (normalizedList.some((item) => item.barcode === code)) {
      setAddError("هذا الباركود مضاف بالفعل لهذه الوحدة.");
      return;
    }

    setIsCheckingNew(true);
    setAddError("");
    try {
      const res = await apiFetch<BarcodeCheckResponse>("/api/barcodes/check", {
        method: "GET",
        params: {
          barcode: code,
          ignore_unit_id: unitId ?? undefined,
        },
      });
      if (res?.available === false) {
        setAddError(formatConflictText(res.conflict));
        return;
      }

      if (!primaryBarcode.trim()) {
        onPrimaryChange(code);
        onBarcodesChange?.([
          { barcode: code, type: newType, is_primary: true },
          ...extraBarcodes,
        ]);
      } else {
        const next: UnitBarcodeItem[] = [
          ...normalizedList,
          { barcode: code, type: newType, is_primary: false },
        ];
        onBarcodesChange?.(next);
      }
      setNewBarcode("");
      setNewType("alias");
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "تعذر التحقق من الباركود.");
    } finally {
      setIsCheckingNew(false);
    }
  };

  const handlePromoteToPrimary = (targetCode: string) => {
    const target = normalizedList.find((item) => item.barcode === targetCode);
    if (!target || target.is_primary) return;

    const updated: UnitBarcodeItem[] = normalizedList.map((item) => ({
      ...item,
      is_primary: item.barcode === targetCode,
    }));
    const ordered = [
      ...updated.filter((item) => item.is_primary),
      ...updated.filter((item) => !item.is_primary),
    ];

    onPrimaryChange(targetCode);
    onBarcodesChange?.(ordered);
  };

  const handleRemoveBarcode = (targetCode: string) => {
    const remaining = normalizedList.filter((item) => item.barcode !== targetCode);
    const removedWasPrimary = normalizedList.some(
      (item) => item.barcode === targetCode && item.is_primary
    );

    if (remaining.length === 0) {
      onPrimaryChange("");
      onBarcodesChange?.([]);
      return;
    }

    if (removedWasPrimary) {
      const nextPrimary = remaining[0];
      const updated = remaining.map((item, idx) => ({
        ...item,
        is_primary: idx === 0,
      }));
      onPrimaryChange(nextPrimary.barcode);
      onBarcodesChange?.(updated);
    } else {
      onBarcodesChange?.(remaining);
    }
  };

  const borderClass =
    checkState === "conflict"
      ? "border-[#ef4444] focus-visible:ring-[#ef4444]/40"
      : checkState === "available"
        ? "border-[#10b981] focus-visible:ring-[#22C55E]/40"
        : "border-slate-200 dark:border-slate-700 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40";

  return (
    <div ref={containerRef} dir="rtl" className={`relative w-full min-w-[210px] ${className}`}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            dir="ltr"
            value={primaryBarcode}
            onChange={(e) => handlePrimaryInputChange(e.target.value)}
            placeholder={placeholder}
            aria-invalid={checkState === "conflict"}
            className={`w-full h-11 ps-3 pe-8 rounded-lg border bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 transition-colors ${borderClass}`}
          />
          <span
            className="absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center"
            aria-hidden="true"
          >
            {checkState === "checking" && (
              <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />
            )}
            {checkState === "available" && (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E]" />
            )}
            {checkState === "conflict" && (
              <AlertCircle className="w-3.5 h-3.5 text-[#ef4444]" />
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPopoverOpen((prev) => !prev)}
          aria-expanded={popoverOpen}
          aria-label="إدارة الباركودات الإضافية والبديلة"
          title="إدارة الباركودات الإضافية والبديلة"
          className={`h-11 px-2.5 rounded-lg border text-xs font-black shrink-0 inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40 ${
            extraBarcodes.length > 0
              ? "bg-[#0F4C3A] text-white border-[#0F4C3A] hover:bg-[#0B3A2C]"
              : "bg-slate-50 dark:bg-slate-800 text-[#334155] dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
          }`}
        >
          <Barcode className="w-3.5 h-3.5" />
          <span dir="ltr">{extraBarcodes.length > 0 ? `+${extraBarcodes.length}` : "+"}</span>
        </button>
      </div>

      {checkState === "conflict" && conflictMsg && (
        <p className="mt-1 text-[11px] font-bold text-[#ef4444] flex items-start gap-1 leading-snug">
          <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
          <span>{conflictMsg}</span>
        </p>
      )}

      {popoverOpen && (
        <div
          role="dialog"
          aria-label="إدارة الباركودات الإضافية"
          dir="rtl"
          className="absolute z-50 end-0 mt-1.5 w-80 max-w-[92vw] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/60">
            <div className="flex items-center gap-2 min-w-0">
              <Barcode className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E] shrink-0" />
              <span className="text-xs font-black text-[#1F2937] dark:text-slate-100 truncate">
                الباركودات المرتبطة ({normalizedList.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              aria-label="إغلاق"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3 space-y-2.5 max-h-56 overflow-y-auto">
            {normalizedList.length === 0 ? (
              <p className="text-[11px] font-medium text-[#334155] dark:text-slate-400 text-center py-2">
                لا توجد باركودات مسجلة لهذه الوحدة بعد.
              </p>
            ) : (
              normalizedList.map((item) => (
                <div
                  key={item.barcode}
                  className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                    item.is_primary
                      ? "bg-[#0F4C3A]/5 dark:bg-[#22C55E]/10 border-[#0F4C3A]/20 dark:border-[#22C55E]/30"
                      : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      dir="ltr"
                      className="text-xs font-mono font-bold text-[#1F2937] dark:text-slate-100 truncate text-end"
                    >
                      {item.barcode}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          BARCODE_TYPE_BADGE_CLASSES[item.type] || BARCODE_TYPE_BADGE_CLASSES.alias
                        }`}
                      >
                        {BARCODE_TYPE_LABELS[item.type] || item.type}
                      </span>
                      {item.is_primary && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0F4C3A] text-white font-bold inline-flex items-center gap-0.5">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          رئيسي
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!item.is_primary && (
                      <button
                        type="button"
                        onClick={() => handlePromoteToPrimary(item.barcode)}
                        title="تعيين كباركود رئيسي"
                        aria-label="تعيين كباركود رئيسي"
                        className="p-1.5 rounded-md text-[#334155] dark:text-slate-300 hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] hover:bg-[#0F4C3A]/10 dark:hover:bg-[#22C55E]/15 transition-colors"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveBarcode(item.barcode)}
                      title="حذف الباركود"
                      aria-label="حذف الباركود"
                      className="p-1.5 rounded-md text-slate-400 hover:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-2">
            <label className="block text-[11px] font-bold text-[#1F2937] dark:text-slate-200">
              إضافة باركود بديل أو قديم (Alias)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={aliasInputRef}
                type="text"
                dir="ltr"
                value={newBarcode}
                onChange={(e) => {
                  setNewBarcode(e.target.value);
                  if (addError) setAddError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddAlias();
                  }
                }}
                placeholder="6221234567890"
                className="flex-1 min-w-0 h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as UnitBarcodeItem["type"])}
                aria-label="نوع الباركود"
                className="h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
              >
                <option value="alias">بديل</option>
                <option value="manufacturer">مصنّع</option>
                <option value="carton">كرتونة</option>
                <option value="internal">داخلي</option>
              </select>
            </div>

            {addError && (
              <p className="text-[11px] font-bold text-[#ef4444] flex items-start gap-1 leading-snug">
                <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{addError}</span>
              </p>
            )}

            <button
              type="button"
              disabled={isCheckingNew}
              onClick={() => void handleAddAlias()}
              className="w-full h-11 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-black flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/60"
            >
              {isCheckingNew ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{isCheckingNew ? "جاري التحقق..." : "إضافة الباركود"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
