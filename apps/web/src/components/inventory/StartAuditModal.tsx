"use client";

import { useState } from "react";
import type { StockAuditScope, Warehouse } from "@/lib/domain-types";
import { PlusCircle, X } from "lucide-react";

interface StartAuditModalProps {
  open: boolean;
  warehouses: Warehouse[];
  defaultWarehouseId: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    warehouse_id: number;
    type: "guided" | "blind";
    scope: StockAuditScope;
    scope_value?: string;
    auto_create_waste: boolean;
    notes?: string;
  }) => Promise<void>;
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
  onClose,
  onSubmit,
}: StartAuditModalProps) {
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [auditType, setAuditType] = useState<"guided" | "blind">("guided");
  const [scope, setScope] = useState<StockAuditScope>("all");
  const [scopeValue, setScopeValue] = useState("");
  const [autoCreateWaste, setAutoCreateWaste] = useState(false);
  const [notes, setNotes] = useState("");

  if (!open) return null;

  const selectedWarehouse = warehouseId || defaultWarehouseId;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarehouse) return;
    await onSubmit({
      warehouse_id: Number(selectedWarehouse),
      type: auditType,
      scope,
      scope_value: (scope === "category" || scope === "location_bin") && scopeValue.trim() ? scopeValue.trim() : undefined,
      auto_create_waste: autoCreateWaste,
      notes: notes.trim() || undefined,
    });
    setNotes("");
    setScopeValue("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
          <h3 className="text-base font-black text-foreground flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-primary" />
            <span>بدء جلسة جرد ومطابقة مخزنية جديدة</span>
          </h3>
          <button type="button" onClick={onClose} className="text-text-muted hover:text-foreground p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1">المستودع المراد جرده *</label>
            <select
              required
              value={selectedWarehouse}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            >
              <option value="">اختر المستودع</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={String(wh.id)}>
                  {wh.code} | {wh.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">منهجية الجرد *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAuditType("guided")}
                className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                  auditType === "guided"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-text-muted hover:bg-gray-50"
                }`}
              >
                <span className="block font-black mb-0.5">جرد موجه</span>
                <span className="text-[10px] font-normal text-text-muted">عرض رصيد النظام أمام المراجع أثناء العد الفعلي</span>
              </button>

              <button
                type="button"
                onClick={() => setAuditType("blind")}
                className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                  auditType === "blind"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-text-muted hover:bg-gray-50"
                }`}
              >
                <span className="block font-black mb-0.5">جرد أعمى (سري)</span>
                <span className="text-[10px] font-normal text-text-muted">إخفاء رصيد النظام من السيرفر لمنع التحيز</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">نطاق الجرد</label>
            <div className="grid grid-cols-2 gap-2">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScope(opt.value)}
                  className={`p-2.5 rounded-xl border text-right text-xs transition-all ${
                    scope === opt.value
                      ? "border-primary bg-primary/5 text-primary font-bold"
                      : "border-border text-foreground hover:bg-gray-50"
                  }`}
                >
                  <span className="block font-bold">{opt.label}</span>
                  <span className="text-[10px] text-text-muted">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {(scope === "category" || scope === "location_bin") && (
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                {scope === "category" ? "اسم القسم / التصنيف *" : "كود الرف أو الممر (Bin) *"}
              </label>
              <input
                type="text"
                required
                value={scopeValue}
                onChange={(e) => setScopeValue(e.target.value)}
                placeholder={scope === "category" ? "مثال: الألبان والأجبان" : "مثال: A-01"}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs font-bold text-foreground bg-gray-50 border border-border rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCreateWaste}
              onChange={(e) => setAutoCreateWaste(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            <span>تحويل أصناف العجز تلقائياً إلى سجل الهالك والتالف عند الاعتماد</span>
          </label>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">ملاحظات الجلسة أو أسباب التدقيق</label>
            <textarea
              rows={2}
              placeholder="جرد سنوي، جرد دوري مفاجئ، تسليم عهدة جديدة..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60"
            >
              {isSubmitting ? "جاري البدء..." : "بدء الجرد الآن"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
