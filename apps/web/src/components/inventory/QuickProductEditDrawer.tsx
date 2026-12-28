"use client";

import { useEffect, useState } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type { StockAudit, StockAuditItem } from "@/lib/domain-types";
import { Loader2, Save, Wrench, X } from "lucide-react";

interface QuickProductEditDrawerProps {
  open: boolean;
  auditId: number | null;
  item: StockAuditItem | null;
  revealBlind?: boolean;
  onClose: () => void;
  onUpdated: (updatedAudit: StockAudit) => void;
}

export function QuickProductEditDrawer({
  open,
  auditId,
  item,
  revealBlind = false,
  onClose,
  onUpdated,
}: QuickProductEditDrawerProps) {
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [wholesalePrice, setWholesalePrice] = useState("");
  const [minStockLevel, setMinStockLevel] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && item?.product) {
      setName(item.product.name || "");
      setBarcode(item.product.barcode || "");
      setCategory(item.product.category || "");
      setUnit(item.product.unit || "");
      setPurchasePrice(item.product.purchase_price !== undefined ? String(item.product.purchase_price) : String(item.unit_cost ?? ""));
      setSellingPrice(item.product.price !== undefined ? String(item.product.price) : "");
      setWholesalePrice(item.product.wholesale_price !== undefined ? String(item.product.wholesale_price) : "");
      setMinStockLevel(item.product.min_stock_level !== undefined ? String(item.product.min_stock_level) : "");
      setErrorMsg(null);
    }
  }, [open, item]);

  if (!open || !auditId || !item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg("اسم المنتج مطلوب.");
      return;
    }

    setIsSaving(true);
    try {
      const qs = revealBlind ? "?reveal_blind=1" : "";
      const res = await fetch(`${API_BASE}/inventory/audits/${auditId}/items/${item.id}/product${qs}`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: name.trim(),
          barcode: barcode.trim() || null,
          category: category.trim() || null,
          unit: unit.trim() || null,
          purchase_price: purchasePrice !== "" ? Number(purchasePrice) : undefined,
          selling_price: sellingPrice !== "" ? Number(sellingPrice) : undefined,
          wholesale_price: wholesalePrice !== "" ? Number(wholesalePrice) : undefined,
          min_stock_level: minStockLevel !== "" ? Number(minStockLevel) : undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر تحديث بيانات كارت الصنف");
      }
      onUpdated(json.data as StockAudit);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex justify-end">
      <div className="bg-white w-full max-w-md h-full shadow-2xl border-r border-border flex flex-col animate-in slide-in-from-left duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-gray-50/70">
          <div>
            <h3 className="text-sm font-black text-foreground flex items-center gap-2">
              <Wrench className="w-4 h-4 text-primary" />
              <span>تعديل سريع لكارت الصنف</span>
            </h3>
            <p className="text-[11px] text-text-muted mt-0.5">
              يتم تحديث البيانات والتقييم المالي فوراً دون فقدان أرقام العدّ المدخلة
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-text-muted hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">الباركود الرئيسي</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">الوحدة</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="قطعة / كرتونة"
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">القسم / التصنيف</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">حد الطلب الأدنى</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="border-t border-border pt-3 space-y-3">
            <p className="text-[11px] font-black text-text-muted">الأسعار والتقييم المالي للفروقات</p>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">سعر الشراء الأخير (يُقيَّم عليه العجز والزيادة)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold bg-amber-50/50 border border-amber-200 rounded-xl focus:outline-none focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">سعر البيع (قطاعي)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">سعر الجملة</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-border flex items-center justify-end gap-2 mt-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold shadow-sm hover:bg-primary/90 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isSaving ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
