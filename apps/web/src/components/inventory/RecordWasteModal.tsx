"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import type { DamagedGoodsReason, Warehouse } from "@/lib/domain-types";
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  REASON_OPTIONS,
  isRecordDeductedStatus,
  type WasteProductLookupItem,
  type WasteProductUnitOption,
} from "./waste-types";

interface RecordWasteModalProps {
  open: boolean;
  warehouses: Warehouse[];
  warehouseError: string | null;
  currencySymbol: string;
  defaultWarehouseId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface WasteDraftLine {
  key: string;
  seq: number;
  product: WasteProductLookupItem;
  unitKey: string;
  quantity: string;
  costValue: string;
  reason: DamagedGoodsReason;
  lastTouchedAt: number;
}

function getDefaultUnit(
  item: WasteProductLookupItem,
  preferredUnitId?: number | null
): WasteProductUnitOption | null {
  const units = item.units?.length > 0 ? item.units : [];
  if (units.length === 0) return null;
  if (preferredUnitId != null) {
    const matched = units.find((u) => u.unit_id === preferredUnitId);
    if (matched) return matched;
  }
  return units.find((u) => u.is_base) ?? units[0];
}

function getUnitKey(unit: WasteProductUnitOption | null): string {
  return unit?.unit_id != null ? String(unit.unit_id) : "base";
}

function getLineUnit(line: WasteDraftLine): WasteProductUnitOption | null {
  const units = line.product.units || [];
  if (units.length === 0) return null;
  if (line.unitKey === "base") {
    return units.find((u) => u.is_base) ?? units[0];
  }
  const id = Number(line.unitKey);
  return units.find((u) => u.unit_id === id) ?? units[0];
}

function resolveUnitCost(
  product: WasteProductLookupItem,
  unit: WasteProductUnitOption | null
): number {
  if (unit?.purchase_price != null) return round2(unit.purchase_price);
  if (product.purchase_price != null) {
    return round2(product.purchase_price * (unit?.factor ?? 1));
  }
  return 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function RecordWasteModal({
  open,
  warehouses,
  warehouseError,
  currencySymbol,
  defaultWarehouseId,
  onClose,
  onSuccess,
}: RecordWasteModalProps) {
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [defaultReason, setDefaultReason] = useState<DamagedGoodsReason>("damaged");
  const [disposalStatus, setDisposalStatus] = useState<"disposed" | "written_off" | "pending">(
    "disposed"
  );
  const [notes, setNotes] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [lines, setLines] = useState<WasteDraftLine[]>([]);

  const [barcodeInput, setBarcodeInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [products, setProducts] = useState<WasteProductLookupItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isBarcodeLoading, setIsBarcodeLoading] = useState(false);
  const [isRefreshingStock, setIsRefreshingStock] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProductListOpen, setIsProductListOpen] = useState(false);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const stockRefreshAbortRef = useRef<AbortController | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const productPickerRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const lineSeqRef = useRef(0);
  const linesRef = useRef<WasteDraftLine[]>([]);
  const defaultReasonRef = useRef<DamagedGoodsReason>(defaultReason);
  const warehouseIdRef = useRef(warehouseId);
  const openRef = useRef(open);
  const scanQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeScanCountRef = useRef(0);

  useEffect(() => {
    defaultReasonRef.current = defaultReason;
    warehouseIdRef.current = warehouseId;
    openRef.current = open;
  }, [defaultReason, warehouseId, open]);

  const commitLines = useCallback((updater: (prev: WasteDraftLine[]) => WasteDraftLine[]) => {
    const next = updater(linesRef.current);
    linesRef.current = next;
    setLines(next);
    return next;
  }, []);

  const focusBarcode = useCallback(() => {
    window.requestAnimationFrame(() => {
      barcodeInputRef.current?.focus();
    });
  }, []);

  const flashScanToast = useCallback((msg: string) => {
    setScanToast(msg);
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setScanToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const flashHighlight = useCallback((key: string) => {
    setHighlightedKey(key);
    if (highlightTimerRef.current != null) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedKey(null);
      highlightTimerRef.current = null;
    }, 1100);
  }, []);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      stockRefreshAbortRef.current?.abort();
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
      if (highlightTimerRef.current != null) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isProductListOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!productPickerRef.current?.contains(e.target as Node)) {
        setIsProductListOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [isProductListOpen]);

  // Reset clean state whenever modal opens
  useEffect(() => {
    if (!open) {
      openRef.current = false;
      searchAbortRef.current?.abort();
      stockRefreshAbortRef.current?.abort();
      return;
    }
    openRef.current = true;
    const nextWh = defaultWarehouseId || (warehouses[0] ? String(warehouses[0].id) : "");
    setWarehouseId(nextWh);
    warehouseIdRef.current = nextWh;
    setDefaultReason("damaged");
    defaultReasonRef.current = "damaged";
    setDisposalStatus("disposed");
    setNotes("");
    setImageUrl(null);
    setIsUploadingImage(false);
    setImageUploadError(null);
    linesRef.current = [];
    setLines([]);
    lineSeqRef.current = 0;
    activeScanCountRef.current = 0;
    setIsBarcodeLoading(false);
    setIsRefreshingStock(false);
    setBarcodeInput("");
    setSearchQuery("");
    setLookupError(null);
    setScanToast(null);
    setModalError(null);
    setConfirmDiscard(false);
    setIsProductListOpen(false);
    setHighlightedKey(null);
    const t = window.setTimeout(() => barcodeInputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open, defaultWarehouseId, warehouses]);

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (linesRef.current.length > 0 && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isSubmitting, confirmDiscard, onClose]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        if (isProductListOpen) {
          setIsProductListOpen(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, isProductListOpen, requestClose]);

  // Lazy, debounced, abortable product search scoped to the selected warehouse
  useEffect(() => {
    if (!open || !warehouseId) return;

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsSearching(true);
      try {
        const params = new URLSearchParams({
          warehouse_id: warehouseId,
          limit: "25",
        });
        if (searchQuery.trim()) {
          params.set("q", searchQuery.trim());
        }
        const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر تحميل قائمة الأصناف");
        }
        const rows = Array.isArray(json?.data) ? (json.data as WasteProductLookupItem[]) : [];
        setProducts(rows);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setProducts([]);
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [open, warehouseId, searchQuery]);

  const addOrIncrementProduct = useCallback(
    (item: WasteProductLookupItem, preferredUnitId?: number | null) => {
      const unit = getDefaultUnit(item, preferredUnitId);
      const unitKey = getUnitKey(unit);
      const unitLabel = unit?.name || item.unit || "وحدة";
      setModalError(null);
      setLookupError(null);
      setConfirmDiscard(false);

      let targetKey = "";
      let incrementedQty: number | null = null;

      commitLines((prev) => {
        const existingIdx = prev.findIndex(
          (line) => line.product.id === item.id && line.unitKey === unitKey
        );
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const curr = Number.parseFloat(existing.quantity);
          const nextQty = round2((Number.isFinite(curr) && curr > 0 ? curr : 0) + 1);
          targetKey = existing.key;
          incrementedQty = nextQty;
          const updated = [...prev];
          updated[existingIdx] = {
            ...existing,
            product: item,
            quantity: String(nextQty),
            lastTouchedAt: Date.now(),
          };
          return updated;
        }
        const seq = ++lineSeqRef.current;
        const newKey = `${item.id}-${unitKey}-${seq}`;
        targetKey = newKey;
        const unitCost = resolveUnitCost(item, unit);
        return [
          {
            key: newKey,
            seq,
            product: item,
            unitKey,
            quantity: "1",
            costValue: String(unitCost),
            reason: defaultReasonRef.current,
            lastTouchedAt: Date.now(),
          },
          ...prev,
        ];
      });

      if (targetKey) {
        flashHighlight(targetKey);
      }

      if (incrementedQty != null) {
        flashScanToast(`تمت زيادة كمية «${item.name}» (${unitLabel}) إلى ${formatArNumber(incrementedQty)}`);
      } else {
        flashScanToast(`تمت إضافة «${item.name}» (${unitLabel}) إلى الفاتورة`);
      }

      setSearchQuery("");
      setIsProductListOpen(false);
      focusBarcode();
    },
    [commitLines, flashHighlight, flashScanToast, focusBarcode]
  );

  // Refresh stock for every row currently in the invoice in a single batch call when warehouse changes
  const handleWarehouseChange = async (nextWarehouseId: string) => {
    stockRefreshAbortRef.current?.abort();
    setWarehouseId(nextWarehouseId);
    warehouseIdRef.current = nextWarehouseId;
    setModalError(null);
    setConfirmDiscard(false);

    const currentLines = linesRef.current;
    if (currentLines.length === 0 || !nextWarehouseId) {
      setIsRefreshingStock(false);
      return;
    }

    const controller = new AbortController();
    stockRefreshAbortRef.current = controller;
    setIsRefreshingStock(true);

    try {
      const uniqueIds = Array.from(new Set(currentLines.map((l) => l.product.id)));
      const params = new URLSearchParams({
        warehouse_id: nextWarehouseId,
        product_ids: uniqueIds.join(","),
      });
      const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !Array.isArray(json?.data)) {
        throw new Error(json?.message || "تعذر تحديث أرصدة المستودع الجديد");
      }

      if (controller.signal.aborted || warehouseIdRef.current !== nextWarehouseId) {
        return;
      }

      const freshById = new Map<number, number>(
        (json.data as WasteProductLookupItem[]).map((item) => [item.id, item.available_stock])
      );

      commitLines((prev) =>
        prev.map((line) => ({
          ...line,
          product: {
            ...line.product,
            available_stock: freshById.get(line.product.id) ?? 0,
          },
        }))
      );
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === "AbortError") return;
      // Do not overwrite existing stock figures with zeros on network/server failure;
      // notify the user while atomic submit validation guards stock on the server.
      setLookupError((err as Error)?.message || "تعذر تحديث أرصدة الأصناف للمستودع المختار");
    } finally {
      if (stockRefreshAbortRef.current === controller) {
        setIsRefreshingStock(false);
      }
    }
  };

  const handleBarcodeLookup = () => {
    const code = barcodeInput.trim();
    const targetWarehouseId = warehouseId;
    if (!code || !targetWarehouseId) return;

    // Clear immediately so consecutive hardware scans never merge into one input string
    setBarcodeInput("");
    setLookupError(null);
    setModalError(null);
    activeScanCountRef.current += 1;
    setIsBarcodeLoading(true);
    focusBarcode();

    scanQueueRef.current = scanQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (!openRef.current || warehouseIdRef.current !== targetWarehouseId) {
          return;
        }
        try {
          const params = new URLSearchParams({
            warehouse_id: targetWarehouseId,
            barcode: code,
          });
          const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
            headers: getAuthHeaders(),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || json?.status === "error") {
            throw new Error(json?.message || "لم يتم العثور على صنف بهذا الباركود");
          }
          if (!openRef.current || warehouseIdRef.current !== targetWarehouseId) {
            return;
          }
          const rows = Array.isArray(json?.data) ? (json.data as WasteProductLookupItem[]) : [];
          if (rows.length > 0) {
            addOrIncrementProduct(rows[0], rows[0].matched_unit_id ?? null);
          } else {
            setLookupError(`لم يتم العثور على صنف بالباركود: ${code}`);
          }
        } catch (err: unknown) {
          if (openRef.current) {
            setLookupError((err as Error)?.message || "تعذر البحث بالباركود");
          }
        }
      })
      .finally(() => {
        activeScanCountRef.current = Math.max(0, activeScanCountRef.current - 1);
        if (activeScanCountRef.current === 0) {
          setIsBarcodeLoading(false);
        }
        if (openRef.current) {
          focusBarcode();
        }
      });
  };

  const updateLine = (key: string, patch: Partial<WasteDraftLine>) => {
    setModalError(null);
    setConfirmDiscard(false);
    commitLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  const handleLineUnitChange = (line: WasteDraftLine, nextUnitKey: string) => {
    const matched =
      nextUnitKey === "base"
        ? line.product.units.find((u) => u.is_base) ?? null
        : line.product.units.find((u) => String(u.unit_id) === nextUnitKey) ?? null;

    const nextCost = resolveUnitCost(line.product, matched);
    updateLine(line.key, { unitKey: nextUnitKey, costValue: String(nextCost) });
  };

  const stepLineQty = (line: WasteDraftLine, delta: number) => {
    const parsed = Number.parseFloat(line.quantity);
    const base = Number.isFinite(parsed) ? parsed : 0;
    const next = round2(Math.max(0.01, base + delta));
    updateLine(line.key, { quantity: String(next) });
  };

  const removeLine = (key: string) => {
    setModalError(null);
    commitLines((prev) => prev.filter((line) => line.key !== key));
  };

  const applyReasonToAll = () => {
    commitLines((prev) => prev.map((line) => ({ ...line, reason: defaultReason })));
    flashScanToast("تم تطبيق السبب الافتراضي على جميع البنود");
  };

  const deductsNow = isRecordDeductedStatus(disposalStatus);

  // Compute per-line math & aggregated base qty per product_id
  const computed = useMemo(() => {
    const totalBaseByProduct = new Map<number, number>();
    const perLine = lines.map((line) => {
      const unit = getLineUnit(line);
      const parsedQty = Number.parseFloat(line.quantity);
      const parsedCost = Number.parseFloat(line.costValue);
      const safeQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
      const safeCost = Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : 0;
      const factor = unit?.factor ?? 1;
      const baseQty = round4(safeQty * factor);
      const lineTotal = round2(safeQty * safeCost);
      const missingCost =
        line.product.purchase_price == null && (unit?.purchase_price == null);

      totalBaseByProduct.set(
        line.product.id,
        round4((totalBaseByProduct.get(line.product.id) ?? 0) + baseQty)
      );

      return {
        key: line.key,
        unit,
        parsedQty,
        parsedCost,
        safeQty,
        safeCost,
        factor,
        baseQty,
        lineTotal,
        missingCost,
      };
    });

    const totalLoss = round2(perLine.reduce((sum, l) => sum + l.lineTotal, 0));
    const totalBaseUnits = round4(perLine.reduce((sum, l) => sum + l.baseQty, 0));

    const overStockProductIds = new Set<number>();
    if (deductsNow) {
      for (const line of lines) {
        const needed = totalBaseByProduct.get(line.product.id) ?? 0;
        if (needed > line.product.available_stock + 0.0001) {
          overStockProductIds.add(line.product.id);
        }
      }
    }

    return {
      perLineByKey: new Map(perLine.map((l) => [l.key, l])),
      totalBaseByProduct,
      overStockProductIds,
      totalLoss,
      totalBaseUnits,
    };
  }, [lines, deductsNow]);

  const inCartCountByProduct = useMemo(() => {
    const map = new Map<number, number>();
    for (const line of lines) {
      map.set(line.product.id, (map.get(line.product.id) ?? 0) + 1);
    }
    return map;
  }, [lines]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setConfirmDiscard(false);

    if (!warehouseId) {
      setModalError("يرجى اختيار المستودع");
      return;
    }
    if (lines.length === 0) {
      setModalError("أضف صنفاً واحداً على الأقل إلى فاتورة الهالك");
      focusBarcode();
      return;
    }

    const orderedLines = [...lines].sort((a, b) => a.seq - b.seq);

    for (let i = 0; i < orderedLines.length; i++) {
      const line = orderedLines[i];
      const info = computed.perLineByKey.get(line.key)!;
      if (!Number.isFinite(info.parsedQty) || info.parsedQty <= 0) {
        setModalError(`الكمية للصنف «${line.product.name}» غير صحيحة (يجب أن تكون أكبر من الصفر).`);
        return;
      }
      if (!Number.isFinite(info.parsedCost) || info.parsedCost < 0) {
        setModalError(`تكلفة الوحدة للصنف «${line.product.name}» غير صحيحة (صفر أو أكثر).`);
        return;
      }
    }

    if (computed.overStockProductIds.size > 0) {
      const names = Array.from(computed.overStockProductIds)
        .map((id) => {
          const line = orderedLines.find((l) => l.product.id === id);
          const needed = computed.totalBaseByProduct.get(id) ?? 0;
          const avail = line?.product.available_stock ?? 0;
          return `${line?.product.name ?? `#${id}`} (المطلوب ${formatArNumber(needed)} / المتاح ${formatArNumber(avail)})`;
        })
        .join("، ");
      setModalError(
        `بعض الأصناف تتجاوز الرصيد المتاح بالمستودع: ${names}. قلّل الكمية أو اختر «قيد المراجعة».`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste/batch`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          warehouse_id: Number(warehouseId),
          reason: defaultReason,
          disposal_status: disposalStatus,
          notes: notes.trim() || undefined,
          image_url: imageUrl || undefined,
          items: orderedLines.map((line) => {
            const info = computed.perLineByKey.get(line.key)!;
            return {
              product_id: line.product.id,
              product_unit_id: info.unit?.unit_id ?? null,
              quantity: info.parsedQty,
              cost_value: info.parsedCost,
              reason: line.reason,
            };
          }),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر حفظ فاتورة الهالك");
      }
      onSuccess(json?.message || "تم تسجيل فاتورة الهالك بنجاح");
      onClose();
    } catch (err: unknown) {
      setModalError((err as Error)?.message || "حدث خطأ أثناء حفظ فاتورة الهالك");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProofImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageUploadError("يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setImageUploadError("حجم الصورة يتجاوز الحد الأقصى (8 ميجابايت).");
      return;
    }
    setImageUploadError(null);
    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "general");
      const res = await fetch(`${API_BASE}/media/upload`, {
        method: "POST",
        headers: getAuthHeaders({ omitContentType: true }),
        body: formData,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data?.url) {
        throw new Error(json?.message || "تعذر رفع صورة الإثبات");
      }
      setImageUrl(String(json.data.url));
    } catch (err: unknown) {
      setImageUploadError((err as Error)?.message || "حدث خطأ أثناء رفع الصورة");
    } finally {
      setIsUploadingImage(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) requestClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-waste-title"
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0e261d]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-700/80">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <ReceiptText className="size-5" />
            </div>
            <div>
              <h3
                id="record-waste-title"
                className="text-base font-black text-slate-900 dark:text-slate-100"
              >
                فاتورة هالك / إتلاف جديدة
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                امسح أو ابحث لإضافة الأصناف تباعاً، ثم احفظ الفاتورة بالكامل دفعة واحدة برقم محضر موحّد
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="إغلاق النافذة"
            disabled={isSubmitting}
            onClick={requestClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="waste-voucher-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {warehouseError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle className="size-4 shrink-0" />
                <span>{warehouseError}</span>
              </div>
            )}

            {confirmDiscard && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>يوجد {formatArNumber(lines.length)} صنف غير محفوظ. هل تريد إغلاق الفاتورة ومسح القائمة؟</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-[#133327] dark:text-amber-200"
                  >
                    متابعة التعديل
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                  >
                    إغلاق ومسح
                  </button>
                </div>
              </div>
            )}

            {modalError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            {/* Invoice Header Controls */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 md:grid-cols-12 dark:border-slate-700/70 dark:bg-[#133327]/50">
              <div className="md:col-span-4">
                <label
                  htmlFor="waste-warehouse"
                  className="mb-1 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  <span>المستودع *</span>
                  {isRefreshingStock && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                      <Loader2 className="size-3 animate-spin" />
                      تحديث الأرصدة
                    </span>
                  )}
                </label>
                <select
                  id="waste-warehouse"
                  required
                  value={warehouseId}
                  onChange={(e) => handleWarehouseChange(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-100"
                >
                  {warehouses.length === 0 ? (
                    <option value="">لا توجد مستودعات مسجلة</option>
                  ) : (
                    warehouses.map((wh) => (
                      <option key={wh.id} value={String(wh.id)}>
                        {wh.code} | {wh.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="waste-default-reason"
                  className="mb-1 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  <span>السبب الافتراضي</span>
                  {lines.length > 0 && (
                    <button
                      type="button"
                      onClick={applyReasonToAll}
                      className="text-[10px] font-bold text-[#0F4C3A] underline-offset-2 hover:underline dark:text-emerald-300"
                    >
                      تطبيق على الكل
                    </button>
                  )}
                </label>
                <select
                  id="waste-default-reason"
                  value={defaultReason}
                  onChange={(e) => {
                    const nextReason = e.target.value as DamagedGoodsReason;
                    defaultReasonRef.current = nextReason;
                    setDefaultReason(nextReason);
                  }}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-100"
                >
                  {REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-5">
                <span className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200">
                  طريقة التنفيذ
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { value: "disposed" as const, label: "إعدام فوري" },
                    { value: "written_off" as const, label: "شطب دفتري" },
                    { value: "pending" as const, label: "قيد المراجعة" },
                  ].map((opt) => {
                    const active = disposalStatus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDisposalStatus(opt.value)}
                        className={`h-10 rounded-xl border px-2 text-center text-[11px] font-bold transition-colors ${
                          active
                            ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-emerald-500 dark:bg-emerald-600"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-300 dark:hover:bg-[#164233]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Rapid Continuous Barcode + Search Bar */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <label
                  htmlFor="waste-barcode"
                  className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  مسح باركود سريع (إضافة متتالية)
                </label>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Barcode className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={barcodeInputRef}
                      id="waste-barcode"
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleBarcodeLookup();
                        }
                      }}
                      placeholder="امسح الباركود واضغط Enter للإضافة..."
                      className="h-10 w-full rounded-xl border border-[#0F4C3A]/40 bg-emerald-50/30 pl-2 pr-8 font-mono text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15 dark:border-emerald-700/60 dark:bg-[#133327] dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleBarcodeLookup}
                    disabled={!barcodeInput.trim() || !warehouseId || isBarcodeLoading}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#0F4C3A] px-3 text-xs font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    {isBarcodeLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                    <span>إضافة</span>
                  </button>
                </div>
              </div>

              <div ref={productPickerRef} className="relative md:col-span-7">
                <label
                  htmlFor="waste-product-search"
                  className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  أو بحث بالاسم / SKU لإضافة صنف
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="waste-product-search"
                    type="text"
                    autoComplete="off"
                    value={searchQuery}
                    onFocus={() => setIsProductListOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsProductListOpen(true);
                    }}
                    placeholder="اكتب اسم الصنف أو الباركود ثم اضغط لإضافته..."
                    className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-9 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
                  />
                  {isSearching ? (
                    <Loader2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-slate-400" />
                  ) : searchQuery ? (
                    <button
                      type="button"
                      aria-label="مسح البحث"
                      onClick={() => {
                        setSearchQuery("");
                        setIsProductListOpen(true);
                      }}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>

                {isProductListOpen && (
                  <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#081b14]">
                    {isSearching && products.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 p-4 text-xs text-slate-500">
                        <Loader2 className="size-4 animate-spin" />
                        <span>جاري البحث...</span>
                      </div>
                    ) : products.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        لا توجد أصناف مطابقة للبحث
                      </div>
                    ) : (
                      products.map((item) => {
                        const outOfStock = item.available_stock <= 0;
                        const countInCart = inCartCountByProduct.get(item.id) ?? 0;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => addOrIncrementProduct(item)}
                            className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-right text-xs transition-colors last:border-b-0 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-[#133327]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                                  {item.name}
                                </span>
                                {countInCart > 0 && (
                                  <span className="shrink-0 rounded-full bg-[#0F4C3A] px-1.5 py-0.5 text-[9px] font-bold text-white dark:bg-emerald-600">
                                    مضاف ({countInCart})
                                  </span>
                                )}
                              </div>
                              <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {item.barcode || item.sku || "بدون باركود"}
                                {item.purchase_price != null
                                  ? ` · تكلفة: ${formatArNumber(item.purchase_price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                  : ""}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                outOfStock
                                  ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                                  : "bg-emerald-50 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300"
                              }`}
                            >
                              متاح: {formatArNumber(item.available_stock)} {item.unit}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Inline Feedback Toasts */}
            {scanToast && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#0F4C3A] dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{scanToast}</span>
              </div>
            )}

            {lookupError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLookupError(null)}
                  className="rounded p-0.5 hover:opacity-70"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            {/* Editable Invoice Items Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700/80">
              {lines.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 bg-slate-50/60 px-4 py-10 text-center dark:bg-[#133327]/30">
                  <PackagePlus className="size-9 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    الفاتورة فارغة حالياً
                  </p>
                  <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                    ابدأ بمسح الباركود في الحقل أعلاه أو اختر الأصناف من البحث. تكرار مسح نفس الصنف يزيد كميته تلقائياً بمقدار 1.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                        <th className="w-10 px-3 py-2.5 text-center font-bold">#</th>
                        <th className="px-3 py-2.5 font-bold">الصنف والرصيد</th>
                        <th className="w-32 px-3 py-2.5 font-bold">الوحدة</th>
                        <th className="w-36 px-3 py-2.5 text-center font-bold">الكمية</th>
                        <th className="w-28 px-3 py-2.5 font-bold">تكلفة الوحدة</th>
                        <th className="w-36 px-3 py-2.5 font-bold">السبب</th>
                        <th className="w-28 px-3 py-2.5 font-bold">الإجمالي</th>
                        <th className="w-12 px-2 py-2.5 text-center font-bold">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {lines.map((line, idx) => {
                        const info = computed.perLineByKey.get(line.key)!;
                        const isOverStock = computed.overStockProductIds.has(line.product.id);
                        const totalNeeded =
                          computed.totalBaseByProduct.get(line.product.id) ?? 0;
                        const isHighlighted = highlightedKey === line.key;

                        return (
                          <tr
                            key={line.key}
                            className={`transition-colors ${
                              isHighlighted
                                ? "bg-emerald-50/90 dark:bg-emerald-950/50"
                                : isOverStock
                                ? "bg-red-50/50 dark:bg-red-950/25"
                                : "hover:bg-slate-50/70 dark:hover:bg-[#133327]/40"
                            }`}
                          >
                            <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                {line.product.name}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  {line.product.barcode || line.product.sku || "بدون باركود"}
                                </span>
                                <span
                                  className={`rounded-full px-1.5 py-0.5 font-bold tabular-nums ${
                                    isOverStock
                                      ? "bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300"
                                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  المتاح: {formatArNumber(line.product.available_stock)} {line.product.unit}
                                </span>
                                {isOverStock && (
                                  <span className="font-bold text-red-600 dark:text-red-400">
                                    المطلوب بالفاتورة: {formatArNumber(totalNeeded)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {line.product.units.length > 1 ? (
                                <select
                                  aria-label={`وحدة ${line.product.name}`}
                                  value={line.unitKey}
                                  onChange={(e) => handleLineUnitChange(line, e.target.value)}
                                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-100"
                                >
                                  {line.product.units.map((u) => {
                                    const k = u.unit_id != null ? String(u.unit_id) : "base";
                                    return (
                                      <option key={k} value={k}>
                                        {u.name} {u.is_base ? "" : `(×${formatArNumber(u.factor)})`}
                                      </option>
                                    );
                                  })}
                                </select>
                              ) : (
                                <span className="text-slate-700 dark:text-slate-300">
                                  {info.unit?.name || line.product.unit}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  aria-label="إنقاص الكمية"
                                  onClick={() => stepLineQty(line, -1)}
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-300"
                                >
                                  <Minus className="size-3.5" />
                                </button>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  required
                                  aria-label={`كمية ${line.product.name}`}
                                  value={line.quantity}
                                  onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                                  className={`h-8 w-16 rounded-lg border bg-white px-1.5 text-center text-xs font-bold tabular-nums text-slate-900 focus:outline-none dark:bg-[#0e261d] dark:text-slate-100 ${
                                    isOverStock
                                      ? "border-red-500"
                                      : "border-slate-300 focus:border-[#0F4C3A] dark:border-slate-700"
                                  }`}
                                />
                                <button
                                  type="button"
                                  aria-label="زيادة الكمية"
                                  onClick={() => stepLineQty(line, 1)}
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-300"
                                >
                                  <Plus className="size-3.5" />
                                </button>
                              </div>
                              {info.factor !== 1 && info.safeQty > 0 && (
                                <p className="mt-0.5 text-center text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                                  = {formatArNumber(info.baseQty)} {line.product.unit}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                required
                                aria-label={`تكلفة ${line.product.name}`}
                                value={line.costValue}
                                onChange={(e) => updateLine(line.key, { costValue: e.target.value })}
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs tabular-nums text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-100"
                              />
                              {info.missingCost && (
                                <span className="mt-0.5 block text-[9px] font-medium text-amber-700 dark:text-amber-300">
                                  بدون تكلفة شراء
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <select
                                aria-label={`سبب ${line.product.name}`}
                                value={line.reason}
                                onChange={(e) =>
                                  updateLine(line.key, {
                                    reason: e.target.value as DamagedGoodsReason,
                                  })
                                }
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-100"
                              >
                                {REASON_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.shortLabel}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5 font-black tabular-nums text-red-600 dark:text-red-400">
                              {formatArNumber(info.lineTotal, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <button
                                type="button"
                                aria-label={`حذف ${line.product.name}`}
                                onClick={() => removeLine(line.key)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {computed.overStockProductIds.size > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  إجمالي الكميات لبعض الأصناف يتجاوز الرصيد المتاح بالمخزن. قلّل الكمية أو غيّر طريقة التنفيذ إلى «قيد المراجعة».
                </span>
              </div>
            )}

            {/* Voucher Notes & Optional Proof Photo */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="waste-notes"
                  className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  ملاحظات الفاتورة / تفاصيل الواقعة
                </label>
                <textarea
                  id="waste-notes"
                  rows={2}
                  maxLength={2000}
                  placeholder="رقم التشغيلة، جرد الرفوف، اسم المسؤول..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
                />
              </div>

              <div>
                <span className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200">
                  صورة إثبات التلف (اختياري)
                </span>
                {imageUrl ? (
                  <div className="relative flex h-[62px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-1.5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt="معاينة صورة إثبات التلف"
                      className="h-12 w-12 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <span className="flex-1 truncate text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-300">
                      تم إرفاق الصورة
                    </span>
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      aria-label="إزالة صورة الإثبات"
                      className="rounded-lg p-1 text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex h-[62px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-600 transition-colors hover:border-[#0F4C3A] hover:text-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-slate-300 dark:hover:border-emerald-500">
                    {isUploadingImage ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Camera className="size-4" />
                    )}
                    <span>{isUploadingImage ? "جاري الرفع..." : "إرفاق صورة"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      onChange={handleProofImageChange}
                      disabled={isUploadingImage || isSubmitting}
                      className="sr-only"
                    />
                  </label>
                )}
                {imageUploadError && (
                  <p className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                    {imageUploadError}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-col items-stretch justify-between gap-3 border-t border-slate-200 bg-slate-50/90 px-5 py-3.5 sm:flex-row sm:items-center dark:border-slate-700/80 dark:bg-[#0a1d16]">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-[#133327]">
                <span className="text-slate-500 dark:text-slate-400">الأصناف: </span>
                <span className="font-black tabular-nums text-slate-900 dark:text-slate-100">
                  {formatArNumber(lines.length)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-[#133327]">
                <span className="text-slate-500 dark:text-slate-400">الوحدات الأساسية: </span>
                <span className="font-black tabular-nums text-slate-900 dark:text-slate-100">
                  {formatArNumber(computed.totalBaseUnits)}
                </span>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 dark:border-red-900/60 dark:bg-red-950/40">
                <span className="text-red-800 dark:text-red-200">إجمالي الخسارة: </span>
                <span className="font-black tabular-nums text-red-600 dark:text-red-300">
                  {formatArNumber(computed.totalLoss, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  {currencySymbol}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={requestClose}
                className="h-11 rounded-xl px-4 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isUploadingImage ||
                  warehouses.length === 0 ||
                  lines.length === 0 ||
                  computed.overStockProductIds.size > 0
                }
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F4C3A] px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {isSubmitting && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {isSubmitting
                    ? "جاري حفظ الفاتورة..."
                    : deductsNow
                    ? `حفظ وخصم الفاتورة (${formatArNumber(lines.length)})`
                    : `حفظ قيد المراجعة (${formatArNumber(lines.length)})`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
