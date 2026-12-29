"use client";

import { useEffect } from "react";
import { Printer, X, ArrowLeft } from "lucide-react";
import { BarcodeSvg } from "@/components/inventory/BarcodeSvg";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import type { WarehouseTransfer } from "@/lib/domain-types";

const STATUS_LABELS: Record<string, string> = {
  pending: "قيد المراجعة والاعتماد",
  approved: "معتمد وجاهز للشحن",
  received: "تم الاستلام والترحيل",
  rejected: "مرفوض / ملغى",
};

export type PrintableWarehouseTransfer = WarehouseTransfer & {
  from_warehouse?: WarehouseTransfer["fromWarehouse"];
  to_warehouse?: WarehouseTransfer["toWarehouse"];
};

export function TransferSlipModal({
  transfer,
  open,
  onClose,
}: {
  transfer: PrintableWarehouseTransfer | null;
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !transfer) return null;

  const items = transfer.items ?? [];
  const totalRequested = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const totalReceived = items.reduce(
    (sum, item) => sum + Number(item.received_quantity ?? (transfer.status === "received" ? item.quantity : 0)),
    0
  );

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label={`طباعة إذن التحويل ${transfer.transfer_number}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Toolbar (hidden in print) */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-700/80 dark:bg-[#133327] print:hidden">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              إذن تحويل مخزني قابل للطباعة
            </h2>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-300" dir="ltr">
              {transfer.transfer_number}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0b3a2c] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Printer className="size-3.5" />
              <span>طباعة / حفظ PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex size-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-[#0e261d] dark:text-slate-300"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="overflow-y-auto bg-white p-6 text-slate-900 print:overflow-visible print:p-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0F4C3A] pb-4">
            <div>
              <div className="text-xs font-bold text-[#0F4C3A]">سند حركة داخلية — إذن تحويل مخزني</div>
              <h1 className="mt-1 text-xl font-black text-slate-900">
                إذن تحويل رقم <span className="tabular-nums" dir="ltr">{transfer.transfer_number}</span>
              </h1>
              <div className="mt-1.5 inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                الحالة: {STATUS_LABELS[transfer.status] ?? transfer.status}
              </div>
            </div>
            <div className="w-52 rounded-xl border border-slate-200 bg-white p-2 text-center">
              <BarcodeSvg value={transfer.transfer_number} height={42} showText />
            </div>
          </div>

          {/* Route & Meta Grid */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold text-slate-500">من المستودع (المصدر)</div>
              <div className="mt-1 text-sm font-black text-slate-900">
                {transfer.from_warehouse?.name || transfer.fromWarehouse?.name || "—"}
              </div>
              <div className="text-[11px] font-medium text-slate-500" dir="ltr">
                {transfer.from_warehouse?.code || transfer.fromWarehouse?.code || ""}
              </div>
            </div>

            <div className="flex items-center justify-center rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-3 text-[#0F4C3A]">
              <div className="flex flex-col items-center gap-1">
                <ArrowLeft className="size-5" />
                <span className="text-[11px] font-bold">اتجاه النقل</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold text-slate-500">إلى المستودع (الوجهة)</div>
              <div className="mt-1 text-sm font-black text-slate-900">
                {transfer.to_warehouse?.name || transfer.toWarehouse?.name || "—"}
              </div>
              <div className="text-[11px] font-medium text-slate-500" dir="ltr">
                {transfer.to_warehouse?.code || transfer.toWarehouse?.code || ""}
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <span className="block text-[10px] font-bold text-slate-500">تاريخ الإنشاء</span>
              <span className="font-bold text-slate-800">{formatArDate(transfer.created_at)}</span>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <span className="block text-[10px] font-bold text-slate-500">بواسطة</span>
              <span className="font-bold text-slate-800">{transfer.creator?.name || "—"}</span>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <span className="block text-[10px] font-bold text-slate-500">تاريخ الاعتماد</span>
              <span className="font-bold text-slate-800">
                {transfer.approved_at ? formatArDate(transfer.approved_at) : "لم يُعتمد بعد"}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <span className="block text-[10px] font-bold text-slate-500">تاريخ الاستلام</span>
              <span className="font-bold text-slate-800">
                {transfer.received_at ? formatArDate(transfer.received_at) : "بانتظار الاستلام"}
              </span>
            </div>
          </div>

          {/* Items Table */}
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-300">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border-b border-slate-300 px-3 py-2 font-black">#</th>
                  <th className="border-b border-slate-300 px-3 py-2 font-black">الصنف</th>
                  <th className="border-b border-slate-300 px-3 py-2 font-black">الباركود</th>
                  <th className="border-b border-slate-300 px-3 py-2 font-black">الوحدة</th>
                  <th className="border-b border-slate-300 px-3 py-2 text-center font-black">الكمية المطلوبة</th>
                  <th className="border-b border-slate-300 px-3 py-2 text-center font-black">المستلمة</th>
                  <th className="border-b border-slate-300 px-3 py-2 text-center font-black">الفارق</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const req = Number(item.quantity || 0);
                  const hasRec = item.received_quantity !== null && item.received_quantity !== undefined;
                  const rec = hasRec ? Number(item.received_quantity) : (transfer.status === "received" ? req : null);
                  const diff = rec !== null ? rec - req : null;

                  return (
                    <tr key={item.id ?? idx} className="border-b border-slate-200 last:border-b-0">
                      <td className="px-3 py-2.5 tabular-nums text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        {item.product?.name || `صنف #${item.product_id}`}
                        {item.notes && (
                          <div className="mt-0.5 text-[10px] font-normal text-slate-500">{item.notes}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600" dir="ltr">
                        {item.product?.barcode || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{item.product?.unit || "وحدة"}</td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">{formatArNumber(req)}</td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {rec !== null ? formatArNumber(rec) : "........"}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {diff !== null ? (diff === 0 ? "0" : diff > 0 ? `+${formatArNumber(diff)}` : formatArNumber(diff)) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-black text-slate-900">
                  <td colSpan={4} className="border-t border-slate-300 px-3 py-2">
                    الإجمالي ({formatArNumber(items.length)} صنف)
                  </td>
                  <td className="border-t border-slate-300 px-3 py-2 text-center tabular-nums">
                    {formatArNumber(totalRequested)}
                  </td>
                  <td className="border-t border-slate-300 px-3 py-2 text-center tabular-nums">
                    {transfer.status === "received" ? formatArNumber(totalReceived) : "........"}
                  </td>
                  <td className="border-t border-slate-300 px-3 py-2 text-center tabular-nums">
                    {transfer.status === "received" ? formatArNumber(totalReceived - totalRequested) : "—"}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {transfer.notes && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-black text-slate-700">ملاحظات التحويل:</div>
              <p className="mt-1 whitespace-pre-wrap text-slate-600">{transfer.notes}</p>
            </div>
          )}

          {/* Signatures */}
          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-dashed border-slate-300 pt-6 text-center text-xs">
            <div className="space-y-6">
              <div className="font-black text-slate-800">توقيع المسلّم (أمين المصدر)</div>
              <div className="border-b border-slate-400 pb-1 text-[11px] text-slate-500">
                {transfer.creator?.name || "الاسم والتوقيع"}
              </div>
            </div>
            <div className="space-y-6">
              <div className="font-black text-slate-800">توقيع الناقل / المندوب</div>
              <div className="border-b border-slate-400 pb-1 text-[11px] text-slate-500">
                الاسم والتوقيع والتاريخ
              </div>
            </div>
            <div className="space-y-6">
              <div className="font-black text-slate-800">توقيع المستلم (أمين الوجهة)</div>
              <div className="border-b border-slate-400 pb-1 text-[11px] text-slate-500">
                {transfer.receiver?.name || "الاسم والتوقيع"}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between text-[10px] text-slate-400">
            <span>طُبع عبر نظام MO7I Cashier لإدارة المخزون</span>
            <span dir="ltr">{new Date().toLocaleString("ar-EG")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
