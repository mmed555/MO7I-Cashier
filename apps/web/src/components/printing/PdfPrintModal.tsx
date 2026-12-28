"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";
import {
  DOCUMENT_TYPE_MAP,
  type DocumentType,
  type InvoiceTemplate,
  type ReportPdfPayload,
} from "@/lib/invoice-template-types";
import {
  downloadPdfBlob,
  fetchDocumentPdfBlob,
  fetchInvoiceTemplates,
  fetchReportPdfBlob,
  printPdfBlob,
  printPdfDocument,
  printReportPdf,
} from "@/lib/pdf-print";
import { cn } from "@/lib/utils";

export interface PdfPrintModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  documentType: DocumentType;
  documentId?: number | string | null;
  reportPayload?: ReportPdfPayload | null;
  initialTemplateId?: number | null;
  filename?: string;
  copies?: number;
  onSendWhatsApp?: () => void | Promise<void>;
  whatsappLoading?: boolean;
}

export function PdfPrintModal({
  open,
  onClose,
  title,
  subtitle,
  documentType,
  documentId,
  reportPayload,
  initialTemplateId = null,
  filename,
  copies,
  onSendWhatsApp,
  whatsappLoading = false,
}: PdfPrintModalProps) {
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(
    initialTemplateId ?? null,
  );
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const objectUrlRef = useRef<string | null>(null);

  const docMeta = DOCUMENT_TYPE_MAP[documentType];
  const resolvedTitle = title || `معاينة وطباعة: ${docMeta?.labelAr || "مستند PDF"}`;
  const resolvedFilename = useMemo(() => {
    if (filename) return filename;
    if (documentId !== undefined && documentId !== null) {
      return `${documentType}-${documentId}.pdf`;
    }
    return `${documentType}-${new Date().toISOString().slice(0, 10)}.pdf`;
  }, [documentId, documentType, filename]);

  const canLoadPdf =
    open &&
    ((documentId !== undefined && documentId !== null && String(documentId) !== "") ||
      Boolean(reportPayload));

  const revokeCurrentUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // Reset template selection when modal opens for a new target
  useEffect(() => {
    if (!open) return;
    setSelectedTemplateId(initialTemplateId ?? null);
    setError(null);
  }, [open, documentType, documentId, initialTemplateId]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Cleanup object URL on close or unmount
  useEffect(() => {
    if (!open) {
      revokeCurrentUrl();
      setPdfUrl(null);
      setPdfBlob(null);
    }
    return () => {
      revokeCurrentUrl();
    };
  }, [open, revokeCurrentUrl]);

  // Load templates for this documentType
  useEffect(() => {
    if (!open) return;
    let active = true;
    setTemplatesLoading(true);
    fetchInvoiceTemplates(documentType)
      .then((list) => {
        if (!active) return;
        setTemplates(list);
        setSelectedTemplateId((prev) => {
          if (prev && list.some((t) => t.id === prev)) return prev;
          const defaultTpl =
            list.find((t) => !t.is_system_preset && t.is_default) ||
            list.find((t) => t.is_default) ||
            list[0];
          return defaultTpl ? defaultTpl.id : null;
        });
      })
      .catch(() => {
        if (!active) return;
        setTemplates([]);
      })
      .finally(() => {
        if (active) setTemplatesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, documentType]);

  // Load real server PDF whenever target or selected template changes
  useEffect(() => {
    if (!canLoadPdf) return;

    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);

    const requestPromise = reportPayload
      ? fetchReportPdfBlob(
          {
            ...reportPayload,
            document_type:
              reportPayload.document_type ||
              (documentType === "z_report" ? "z_report" : "financial_report"),
            template_id: selectedTemplateId ?? reportPayload.template_id ?? undefined,
          },
          controller.signal,
        )
      : fetchDocumentPdfBlob(
          documentType,
          documentId as number | string,
          {
            templateId: selectedTemplateId,
            copies,
          },
          controller.signal,
        );

    requestPromise
      .then((blob) => {
        if (!active) return;
        revokeCurrentUrl();
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        setPdfBlob(blob);
        setPdfUrl(url);
      })
      .catch((err) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setPdfBlob(null);
        setPdfUrl(null);
        setError(
          err instanceof Error
            ? err.message
            : "تعذر تحميل ملف PDF من الخادم، يرجى المحاولة مرة أخرى",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    canLoadPdf,
    copies,
    documentId,
    documentType,
    reloadTick,
    reportPayload,
    revokeCurrentUrl,
    selectedTemplateId,
  ]);

  const handlePrint = async () => {
    if (!pdfBlob) return;
    setPrinting(true);
    setError(null);
    try {
      await printPdfBlob(pdfBlob);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر إرسال ملف PDF إلى الطابعة",
      );
    } finally {
      setPrinting(false);
    }
  };

  const handleDownload = () => {
    if (!pdfBlob) return;
    downloadPdfBlob(pdfBlob, resolvedFilename);
  };

  const handleOpenNewTab = () => {
    if (!pdfUrl) return;
    window.open(pdfUrl, "_blank", "noopener,noreferrer");
  };

  if (!open) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[92dvh] max-h-[860px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-10 rounded-xl bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <FileText className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {resolvedTitle}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {subtitle || docMeta?.descriptionAr || "ملف PDF رسمي مُولّد من الخادم"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="size-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Toolbar: Template switcher + Quick actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
            <label
              htmlFor="pdf-modal-template-select"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              القالب:
            </label>
            <div className="relative min-w-[200px] max-w-full flex-1 sm:flex-initial">
              <select
                id="pdf-modal-template-select"
                value={selectedTemplateId ?? ""}
                disabled={templatesLoading || templates.length === 0}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTemplateId(val ? Number(val) : null);
                }}
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] dark:focus:ring-[#22C55E] disabled:opacity-60"
              >
                {templates.length === 0 && (
                  <option value="">
                    {templatesLoading ? "جاري تحميل القوالب..." : "القالب الافتراضي"}
                  </option>
                )}
                {templates.map((tpl) => {
                  const tags: string[] = [tpl.paper_size];
                  if (tpl.is_default && !tpl.is_system_preset) tags.push("افتراضي");
                  if (tpl.is_system_preset) tags.push("جاهز");
                  return (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tags.join(" • ")})
                    </option>
                  );
                })}
              </select>
            </div>
            <Link
              href={`/admin/settings/invoice-templates?type=${documentType}`}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-semibold text-[#0F4C3A] dark:text-[#4ADE80] hover:bg-[#0F4C3A]/10 dark:hover:bg-[#22C55E]/10 transition-colors whitespace-nowrap"
            >
              <Settings2 className="size-3.5" />
              <span className="hidden sm:inline">تخصيص القالب</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {pdfUrl && (
              <button
                type="button"
                onClick={handleOpenNewTab}
                title="فتح في تبويب جديد"
                className="inline-flex items-center justify-center size-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ExternalLink className="size-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              disabled={loading}
              title="تحديث المعاينة"
              className="inline-flex items-center justify-center size-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            </button>

            {onSendWhatsApp && (
              <button
                type="button"
                onClick={onSendWhatsApp}
                disabled={whatsappLoading}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {whatsappLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <MessageCircle className="size-4" />
                )}
                <span>واتساب</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={!pdfBlob || loading}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="size-4" />
              <span>تحميل PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={!pdfBlob || loading || printing}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {printing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Printer className="size-4" />
              )}
              <span>طباعة PDF</span>
            </button>
          </div>
        </div>

        {/* Embedded Server PDF Viewer */}
        <div className="relative flex-1 bg-slate-200/70 dark:bg-slate-950 overflow-hidden">
          {loading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/80 dark:bg-slate-950/80 backdrop-blur-[2px]">
              <Loader2 className="size-8 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
              <div className="text-center">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  جاري توليد ملف PDF من الخادم...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  يتم تطبيق إعدادات الشعار والضريبة والقالب المحدد
                </p>
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
              <div className="size-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertCircle className="size-6" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  تعذر عرض معاينة PDF
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {error}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReloadTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          )}

          {!error && pdfUrl && (
            <iframe
              key={pdfUrl}
              src={`${pdfUrl}#toolbar=1&navpanes=0`}
              title={resolvedTitle}
              className="w-full h-full border-0 bg-white"
            />
          )}

          {!loading && !error && !pdfUrl && !canLoadPdf && (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-500 dark:text-slate-400 gap-2">
              <FileText className="size-8 opacity-50" />
              <p className="text-sm font-semibold">لا يوجد مستند محدد للمعاينة</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface PdfPrintButtonProps {
  documentType: DocumentType;
  documentId?: number | string | null;
  reportPayload?: ReportPdfPayload | null;
  templateId?: number | null;
  copies?: number;
  label?: string;
  mode?: "direct" | "modal";
  title?: string;
  filename?: string;
  onSendWhatsApp?: () => void | Promise<void>;
  className?: string;
  disabled?: boolean;
  onError?: (message: string) => void;
}

export function PdfPrintButton({
  documentType,
  documentId,
  reportPayload,
  templateId = null,
  copies,
  label = "طباعة PDF",
  mode = "modal",
  title,
  filename,
  onSendWhatsApp,
  className,
  disabled = false,
  onError,
}: PdfPrintButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (disabled) return;
    if (mode === "modal") {
      setModalOpen(true);
      return;
    }

    setLoading(true);
    try {
      if (reportPayload) {
        await printReportPdf({
          ...reportPayload,
          template_id: templateId ?? reportPayload.template_id ?? undefined,
        });
      } else if (documentId !== undefined && documentId !== null) {
        await printPdfDocument(documentType, documentId, { templateId, copies });
      }
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : "تعذر طباعة ملف PDF، يرجى المحاولة لاحقاً",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer",
          className,
        )}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Printer className="size-4" />
        )}
        <span>{label}</span>
      </button>

      {mode === "modal" && (
        <PdfPrintModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={title}
          documentType={documentType}
          documentId={documentId}
          reportPayload={reportPayload}
          initialTemplateId={templateId}
          filename={filename}
          copies={copies}
          onSendWhatsApp={onSendWhatsApp}
        />
      )}
    </>
  );
}
