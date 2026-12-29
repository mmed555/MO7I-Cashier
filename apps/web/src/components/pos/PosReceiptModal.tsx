"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Printer,
} from "lucide-react";
import type { CompletedReceiptSnapshot } from "@/components/pos/PosThermalReceipt";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { downloadPdfDocument, printPdfDocument } from "@/lib/pdf-print";
import { getPaymentMethodLabelAr } from "@/lib/pos-helpers";

interface PosReceiptModalProps {
  open: boolean;
  receipt: CompletedReceiptSnapshot | null;
  currencySymbol: string;
  onPrint: () => void;
  onClose: () => void;
  invoiceId?: number | null;
  documentType?: "pos_receipt" | "sales_invoice";
  onPrintPdf?: () => void | Promise<void>;
  onDownloadPdf?: () => void | Promise<void>;
}

export function PosReceiptModal({
  open,
  receipt,
  currencySymbol,
  onPrint,
  onClose,
  invoiceId = null,
  documentType = "pos_receipt",
  onPrintPdf,
  onDownloadPdf,
}: PosReceiptModalProps) {
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  if (!open || !receipt) return null;

  const hasServerInvoice = invoiceId !== null && invoiceId !== undefined;
  const pdfFilename = `${receipt.invoice_number || `${documentType}-${invoiceId}`}.pdf`;

  const handleSendWhatsApp = async () => {
    if (!hasServerInvoice || invoiceId === null || invoiceId === undefined) return;
    setSendingWhatsapp(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/send-invoice`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(
          typeof json?.message === "string"
            ? json.message
            : "تعذر إرسال الفاتورة عبر الواتساب",
        );
      } else {
        setActionSuccess(json?.message || "تم إرسال الفاتورة عبر الواتساب بنجاح");
      }
    } catch {
      setActionError("تعذر الاتصال بخدمة الواتساب حالياً");
    } finally {
      setSendingWhatsapp(false);
    }
  };

  const handlePrintPdf = async () => {
    if (!hasServerInvoice && !onPrintPdf) {
      onPrint();
      return;
    }
    setPrintingPdf(true);
    setActionError(null);
    try {
      if (onPrintPdf) {
        await onPrintPdf();
      } else if (invoiceId !== null && invoiceId !== undefined) {
        await printPdfDocument(documentType, invoiceId);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "تعذر طباعة ملف PDF حالياً",
      );
    } finally {
      setPrintingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!hasServerInvoice && !onDownloadPdf) return;
    setDownloadingPdf(true);
    setActionError(null);
    try {
      if (onDownloadPdf) {
        await onDownloadPdf();
      } else if (invoiceId !== null && invoiceId !== undefined) {
        await downloadPdfDocument(documentType, invoiceId, {
          filename: pdfFilename,
        });
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "تعذر تحميل ملف PDF حالياً",
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 print:hidden"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4 text-center"
        >
          <div className="w-12 h-12 bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 text-[#0F4C3A] dark:text-[#22C55E] border border-[#DCFCE7] dark:border-[#22C55E]/30 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <div>
            <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
              تم حفظ الفاتورة بنجاح!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              {receipt.invoice_number} • {getPaymentMethodLabelAr(receipt.payment_method)}
            </p>
          </div>

          {/* Receipt Summary Slip */}
          <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-right space-y-2 font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">إجمالي الفاتورة:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {receipt.total_amount.toFixed(2)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">المدفوع:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {receipt.paid_amount.toFixed(2)} {currencySymbol}
              </span>
            </div>
            {(receipt.remaining_amount ?? 0) > 0 ? (
              <div className="flex justify-between text-amber-600 dark:text-amber-400 font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
                <span>المتبقي آجل:</span>
                <span>
                  {(receipt.remaining_amount ?? 0).toFixed(2)} {currencySymbol}
                </span>
              </div>
            ) : (
              <div className="flex justify-between text-[#0F4C3A] dark:text-[#4ADE80] font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
                <span>الباقي للعميل:</span>
                <span>
                  {receipt.change_amount.toFixed(2)} {currencySymbol}
                </span>
              </div>
            )}
          </div>

          {actionSuccess && (
            <div className="flex items-start gap-2 text-right text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {actionError && (
            <div className="flex items-start gap-2 text-right text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {hasServerInvoice ? (
            <div className="space-y-2 pt-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  disabled={printingPdf}
                  className="flex-1 min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {printingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  <span>طباعة PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {downloadingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>تحميل PDF</span>
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(true)}
                  className="flex-1 min-h-[40px] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 py-2 rounded-[8px] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>معاينة / تبديل القالب</span>
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={onClose}
                  className="flex-1 min-h-[40px] bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 py-2 rounded-[8px] font-bold text-xs transition-colors cursor-pointer"
                >
                  فاتورة جديدة
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onPrint}
                className="flex-1 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة 80mm</span>
              </button>
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="flex-1 min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white py-2.5 rounded-[8px] font-bold text-xs transition-colors cursor-pointer"
              >
                فاتورة جديدة
              </button>
            </div>
          )}
        </div>
      </div>

      {hasServerInvoice && (
        <PdfPrintModal
          open={pdfModalOpen}
          onClose={() => setPdfModalOpen(false)}
          title={`فاتورة ${receipt.invoice_number}`}
          subtitle={`${receipt.customer_name} • ${getPaymentMethodLabelAr(receipt.payment_method)}`}
          documentType={documentType}
          documentId={invoiceId}
          filename={pdfFilename}
          onSendWhatsApp={handleSendWhatsApp}
          whatsappLoading={sendingWhatsapp}
        />
      )}
    </>
  );
}
