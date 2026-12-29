"use client";

import { useEffect, useState } from "react";
import type { StockAuditScope, Warehouse } from "@/lib/domain-types";
import { AlertCircle, PlusCircle, X } from "lucide-react";

interface StartAuditModalProps {
  open: boolean;
  warehouses: Warehouse[];
  defaultWarehouseId: string;
  isSubmitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    warehouse_id: number;
    type: "guided" | "blind";
    scope: StockAuditScope;
    scope_value?: string;
    auto_create_waste: boolean;
    notes?: string;
  }) => Promise<boolean>;
}

const SCOPE_OPTIONS: { value: StockAuditScope; label: string; desc: string }[] = [
  { value: "all", label: "جرد كلي", desc: "كل أصناف المخزن" },
  { value: "category", label: "حسب القسم", desc: "تصنيف محدد" },
  { value: "location_bin", label: "حسب الرف/الممر", desc: "مثل: A-01" },
  { value: "manual", label: "بالباركود فقط", desc: "جدول فارغ يُملأ بالمسح" },
];

export function StartAuditModal({
  open,
  warehouses,
  defaultWarehouseId,
  isSubmitting,
  errorMsg,
  onClose,
  onSubmit,
}: StartAuditModalProps) {
  const activeWarehouses = warehouses.filter((wh) => !wh.status || wh.status === "active");
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [auditType, setAuditType] = useState<"guided" | "blind">("guided");
  const [scope, setScope] = useState<StockAuditScope>("all");
  const [scopeValue, setScopeValue] = useState("");
  const [autoCreateWaste, setAutoCreateWaste] = useState(false);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLocalError(null);
      setWarehouseId(
        defaultWarehouseId && activeWarehouses.some((w) => String(w.id) === defaultWarehouseId)
          ? defaultWarehouseId
          : activeWarehouses[0]
          ? String(activeWarehouses[0].id)
          : ""
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultWarehouseId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const selectedWarehouse =
    warehouseId && activeWarehouses.some((w) => String(w.id) === warehouseId)
      ? warehouseId
      : activeWarehouses[0]
      ? String(activeWarehouses[0].id)
      : "";

  const displayError = localError || errorMsg;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!selectedWarehouse) {
      setLocalError("يرجى اختيار مستودع نشط لبدء جلسة الجرد.");
      return;
    }
    if ((scope === "category" || scope === "location_bin") && !scopeValue.trim()) {
      setLocalError(scope === "category" ? "يرجى إدخال اسم القسم أو التصنيف." : "يرجى إدخال كود الرف أو الممر.");
      return;
    }
    const ok = await onSubmit({
      warehouse_id: Number(selectedWarehouse),
      type: auditType,
      scope,
      scope_value: (scope === "category" || scope === "location_bin") && scopeValue.trim() ? scopeValue.trim() : undefined,
      auto_create_waste: autoCreateWaste,
      notes: notes.trim() || undefined,
    });
    if (ok) {
      setNotes("");
      setScopeValue("");
      setAutoCreateWaste(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-audit-title"
        className="bg-white dark:bg-[#0e261d] w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-6 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/80 mb-4">
          <h3
            id="start-audit-title"
            className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2"
          >
            <PlusCircle className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
            <span>بدء جلسة جرد ومطابقة مخزنية جديدة</span>
          </h3>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">المستودع المراد جرده *</label>
            <select
              required
              value={selectedWarehouse}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
            >
              {activeWarehouses.length === 0 ? (
                <option value="">لا توجد مستودعات نشطة متاحة</option>
              ) : (
                <>
                  <option value="">اختر المستودع</option>
                  {activeWarehouses.map((wh) => (
                    <option key={wh.id} value={String(wh.id)}>
                      {wh.code} | {wh.name}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">منهجية الجرد *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAuditType("guided")}
                className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                  auditType === "guided"
                    ? "border-[#0F4C3A] bg-emerald-50/70 text-[#0F4C3A] dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#133327]"
                }`}
              >
                <span className="block font-black mb-0.5">جرد موجه</span>
                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">عرض رصيد النظام أمام المراجع أثناء العد الفعلي</span>
              </button>

              <button
                type="button"
                onClick={() => setAuditType("blind")}
                className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                  auditType === "blind"
                    ? "border-[#0F4C3A] bg-emerald-50/70 text-[#0F4C3A] dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#133327]"
                }`}
              >
                <span className="block font-black mb-0.5">جرد أعمى (سري)</span>
                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">إخفاء رصيد النظام من السيرفر لمنع التحيز</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">نطاق الجرد</label>
            <div className="grid grid-cols-2 gap-2">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScope(opt.value)}
                  className={`p-2.5 rounded-xl border text-right text-xs transition-all ${
                    scope === opt.value
                      ? "border-[#0F4C3A] bg-emerald-50/70 text-[#0F4C3A] font-bold dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#133327]"
                  }`}
                >
                  <span className="block font-bold">{opt.label}</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {(scope === "category" || scope === "location_bin") && (
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                {scope === "category" ? "اسم القسم / التصنيف *" : "كود الرف أو الممر (Bin) *"}
              </label>
              <input
                type="text"
                required
                value={scopeValue}
                onChange={(e) => setScopeValue(e.target.value)}
                placeholder={scope === "category" ? "مثال: الألبان والأجبان" : "مثال: A-01"}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#133327]/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCreateWaste}
              onChange={(e) => setAutoCreateWaste(e.target.checked)}
              className="rounded border-slate-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
            />
            <span>تحويل أصناف العجز تلقائياً إلى سجل الهالك والتالف عند الاعتماد</span>
          </label>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">ملاحظات الجلسة أو أسباب التدقيق</label>
            <textarea
              rows={2}
              placeholder="جرد سنوي، جرد دوري مفاجئ، تسليم عهدة جديدة..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#133327] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/80">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting || activeWarehouses.length === 0}
              className="bg-[#0F4C3A] dark:bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 transition-all disabled:opacity-60"
            >
              {isSubmitting ? "جاري البدء..." : "بدء الجرد الآن"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
