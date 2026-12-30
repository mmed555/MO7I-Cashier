"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlignLeft,
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  LayoutGrid,
  Loader2,
  Lock,
  Palette,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  ShoppingBag,
  Sliders,
  Sparkles,
  Stamp,
  Star,
  Table2,
  Trash2,
  Undo2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  CUSTOM_HTML_TOKENS,
  DEFAULT_CUSTOM_CSS_STARTER,
  DEFAULT_CUSTOM_HTML_STARTER,
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_MAP,
  FONT_FAMILY_OPTIONS,
  LANGUAGE_MODE_OPTIONS,
  LAYOUT_KEY_OPTIONS,
  LOGO_POSITION_OPTIONS,
  LOGO_VARIANT_OPTIONS,
  ORIENTATION_OPTIONS,
  PAPER_SIZES,
  PAPER_SIZE_MAP,
  QR_MODE_OPTIONS,
  defaultTemplateConfig,
  normalizeTemplateConfig,
  type DocumentType,
  type FontFamily,
  type InvoiceTemplate,
  type InvoiceTemplateConfig,
  type InvoiceTemplateDraftPayload,
  type LanguageMode,
  type LayoutKey,
  type LogoPosition,
  type LogoVariant,
  type Orientation,
  type PaperSize,
  type QrMode,
} from "@/lib/invoice-template-types";
import {
  cloneInvoiceTemplate,
  createInvoiceTemplate,
  deleteInvoiceTemplate,
  downloadPdfBlob,
  fetchInvoiceTemplates,
  previewTemplateHtml,
  previewTemplatePdfBlob,
  printPdfBlob,
  setDefaultInvoiceTemplate,
  updateInvoiceTemplate,
} from "@/lib/pdf-print";
import { cn } from "@/lib/utils";

const DOC_ICONS: Record<DocumentType, React.ComponentType<{ className?: string }>> = {
  pos_receipt: Receipt,
  sales_invoice: FileText,
  sales_return: RotateCcw,
  purchase_invoice: ShoppingBag,
  purchase_return: Undo2,
  quotation: FileSpreadsheet,
  maintenance_receipt: Wrench,
  z_report: ClipboardCheck,
  financial_report: BarChart3,
};

const VALID_DOC_TYPES = new Set<DocumentType>(DOCUMENT_TYPES.map((d) => d.value));

type AccordionKey =
  | "branding"
  | "page"
  | "header"
  | "meta"
  | "items_table"
  | "totals"
  | "codes"
  | "footer";

interface DraftState {
  name: string;
  description: string;
  paper_size: PaperSize;
  orientation: Orientation;
  language_mode: LanguageMode;
  layout_key: LayoutKey;
  config_json: InvoiceTemplateConfig;
  custom_html: string;
  custom_css: string;
}

interface ToastState {
  type: "success" | "error" | "info";
  message: string;
}

function buildDraftFromTemplate(tpl: InvoiceTemplate): DraftState {
  return {
    name: tpl.name,
    description: tpl.description || "",
    paper_size: tpl.paper_size,
    orientation: tpl.orientation,
    language_mode: tpl.language_mode,
    layout_key: tpl.layout_key,
    config_json: normalizeTemplateConfig(tpl.config_json, tpl.document_type),
    custom_html: tpl.custom_html || "",
    custom_css: tpl.custom_css || "",
  };
}

function buildBlankDraft(docType: DocumentType): DraftState {
  const meta = DOCUMENT_TYPE_MAP[docType];
  return {
    name: `قالب ${meta.shortLabelAr} مخصص`,
    description: "",
    paper_size: meta.defaultPaperSize,
    orientation: "portrait",
    language_mode: "ar",
    layout_key: "classic",
    config_json: defaultTemplateConfig(docType),
    custom_html: "",
    custom_css: "",
  };
}

function ToggleRow({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer select-none group">
      <div className="min-w-0">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
          {label}
        </span>
        {hint && (
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
            {hint}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A] cursor-pointer",
          checked ? "bg-[#0F4C3A] dark:bg-[#22C55E]" : "bg-slate-200 dark:bg-slate-700",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block size-4 transform rounded-full bg-white shadow transition-transform",
            checked ? "-translate-x-4" : "translate-x-0",
          )}
        />
      </button>
    </label>
  );
}

function AccordionSection({
  sectionKey,
  title,
  icon: Icon,
  isOpen,
  onToggle,
  children,
}: {
  sectionKey: AccordionKey;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  isOpen: boolean;
  onToggle: (key: AccordionKey) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      <button
        type="button"
        onClick={() => onToggle(sectionKey)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Icon className="size-4 text-[#0F4C3A] dark:text-[#22C55E]" />
          {title}
        </span>
        <ChevronDown
          className={cn(
            "size-4 text-slate-400 transition-transform duration-200",
            isOpen && "rotate-180",
          )}
        />
      </button>
      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          {children}
        </div>
      )}
    </div>
  );
}

function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        {label}
      </label>
      <div className="flex items-center gap-1.5 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#0F4C3A"}
          onChange={(e) => onChange(e.target.value)}
          className="size-5 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
        />
        <input
          type="text"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full text-[11px] font-mono bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
        />
      </div>
    </div>
  );
}

export interface InvoiceTemplatesStudioProps {
  embedded?: boolean;
  docType?: DocumentType | null;
  revisionRefreshSignal?: number;
  onOpenRevisions?: (template: { id: number; name: string }) => void;
}

function InvoiceTemplatesStudioInner({
  embedded = false,
  docType = null,
  revisionRefreshSignal = 0,
  onOpenRevisions,
}: InvoiceTemplatesStudioProps) {
  const searchParams = useSearchParams();
  const initialDocType = useMemo<DocumentType>(() => {
    if (docType && VALID_DOC_TYPES.has(docType)) return docType;
    const param = searchParams.get("type") as DocumentType | null;
    if (param && VALID_DOC_TYPES.has(param)) return param;
    return "pos_receipt";
  }, [docType, searchParams]);

  const [documentType, setDocumentType] = useState<DocumentType>(initialDocType);
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftState>(() => buildBlankDraft(initialDocType));
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [lastStandardLayout, setLastStandardLayout] = useState<LayoutKey>("classic");

  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [editorMode, setEditorMode] = useState<"visual" | "code">("visual");
  const [openSection, setOpenSection] = useState<AccordionKey | null>("branding");
  const [mobilePane, setMobilePane] = useState<"controls" | "preview">("controls");

  // Preview state
  const [previewMode, setPreviewMode] = useState<"html" | "pdf">("html");
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [htmlPreviewLoading, setHtmlPreviewLoading] = useState(false);
  const [htmlPreviewError, setHtmlPreviewError] = useState<string | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfPreviewLoading, setPdfPreviewLoading] = useState(false);
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(100);
  const [previewRefreshTick, setPreviewRefreshTick] = useState(0);

  // Modals & notifications
  const [toast, setToast] = useState<ToastState | null>(null);
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneName, setCloneName] = useState("");
  const [cloneMode, setCloneMode] = useState<"clone" | "new">("clone");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const customHtmlRef = useRef<HTMLTextAreaElement | null>(null);
  const pdfObjectUrlRef = useRef<string | null>(null);

  const showToast = useCallback((type: ToastState["type"], message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const revokePdfUrl = useCallback(() => {
    if (pdfObjectUrlRef.current) {
      URL.revokeObjectURL(pdfObjectUrlRef.current);
      pdfObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePdfUrl();
    };
  }, [revokePdfUrl]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? null,
    [templates, selectedId],
  );

  const isPreset = Boolean(selectedTemplate?.is_system_preset);
  const isDirty = useMemo(
    () => JSON.stringify(draft) !== savedSnapshot && savedSnapshot !== "",
    [draft, savedSnapshot],
  );

  const applyTemplateToEditor = useCallback((tpl: InvoiceTemplate) => {
    const nextDraft = buildDraftFromTemplate(tpl);
    setSelectedId(tpl.id);
    setDraft(nextDraft);
    setSavedSnapshot(JSON.stringify(nextDraft));
    if (tpl.layout_key === "custom_html") {
      setEditorMode("code");
    } else {
      setEditorMode("visual");
      setLastStandardLayout(tpl.layout_key);
    }
  }, []);

  const loadTemplatesForType = useCallback(
    async (docType: DocumentType, preferredId?: number | null) => {
      setLoadingList(true);
      setListError(null);
      try {
        const list = await fetchInvoiceTemplates(docType);
        setTemplates(list);
        if (list.length > 0) {
          const picked =
            (preferredId ? list.find((t) => t.id === preferredId) : null) ||
            list.find((t) => !t.is_system_preset && t.is_default) ||
            list.find((t) => !t.is_system_preset) ||
            list.find((t) => t.is_default) ||
            list[0];
          applyTemplateToEditor(picked);
        } else {
          const fallback = buildBlankDraft(docType);
          setSelectedId(null);
          setDraft(fallback);
          setSavedSnapshot(JSON.stringify(fallback));
        }
      } catch (err) {
        setTemplates([]);
        setSelectedId(null);
        const fallback = buildBlankDraft(docType);
        setDraft(fallback);
        setSavedSnapshot(JSON.stringify(fallback));
        setListError(
          err instanceof Error
            ? err.message
            : "تعذر تحميل قوالب الطباعة من الخادم",
        );
      } finally {
        setLoadingList(false);
      }
    },
    [applyTemplateToEditor],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTemplatesForType(documentType);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [documentType, loadTemplatesForType, revisionRefreshSignal]);

  // Build draft payload for preview & save
  const draftPayload = useMemo<InvoiceTemplateDraftPayload>(
    () => ({
      document_type: documentType,
      name: draft.name.trim() || `قالب ${DOCUMENT_TYPE_MAP[documentType].shortLabelAr}`,
      description: draft.description.trim() || null,
      paper_size: draft.paper_size,
      orientation: draft.orientation,
      layout_key: draft.layout_key,
      language_mode: draft.language_mode,
      config_json: draft.config_json,
      custom_html: draft.layout_key === "custom_html" ? draft.custom_html : draft.custom_html || null,
      custom_css: draft.layout_key === "custom_html" ? draft.custom_css : draft.custom_css || null,
      is_active: true,
    }),
    [documentType, draft],
  );

  // Debounced live HTML preview (350ms)
  useEffect(() => {
    if (previewMode !== "html") return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setHtmlPreviewLoading(true);
      setHtmlPreviewError(null);
      previewTemplateHtml(draftPayload, controller.signal)
        .then((html) => {
          setPreviewHtml(html);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setHtmlPreviewError(
            err instanceof Error
              ? err.message
              : "تعذر توليد المعاينة الفورية من الخادم",
          );
        })
        .finally(() => {
          setHtmlPreviewLoading(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draftPayload, previewMode, previewRefreshTick]);

  // Fetch real server PDF preview when previewMode === 'pdf'
  const fetchLivePdfPreview = useCallback(async () => {
    setPdfPreviewLoading(true);
    setPdfPreviewError(null);
    try {
      const blob = await previewTemplatePdfBlob(draftPayload);
      revokePdfUrl();
      const url = URL.createObjectURL(blob);
      pdfObjectUrlRef.current = url;
      setPdfBlob(blob);
      setPdfUrl(url);
    } catch (err) {
      setPdfBlob(null);
      setPdfUrl(null);
      setPdfPreviewError(
        err instanceof Error
          ? err.message
          : "تعذر توليد ملف PDF التجريبي على الخادم",
      );
    } finally {
      setPdfPreviewLoading(false);
    }
  }, [draftPayload, revokePdfUrl]);

  useEffect(() => {
    if (previewMode !== "pdf") return;
    const timer = window.setTimeout(() => {
      void fetchLivePdfPreview();
    }, 0);
    return () => window.clearTimeout(timer);
    // Intentionally trigger when switching into PDF tab or manual refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode, previewRefreshTick, documentType, selectedId]);

  const updateConfig = useCallback(
    <S extends keyof InvoiceTemplateConfig, K extends keyof InvoiceTemplateConfig[S]>(
      section: S,
      key: K,
      value: InvoiceTemplateConfig[S][K],
    ) => {
      setDraft((prev) => ({
        ...prev,
        config_json: {
          ...prev.config_json,
          [section]: {
            ...prev.config_json[section],
            [key]: value,
          },
        },
      }));
    },
    [],
  );

  const handleModeSwitch = (mode: "visual" | "code") => {
    setEditorMode(mode);
    setDraft((prev) => {
      if (mode === "code") {
        if (prev.layout_key !== "custom_html") {
          setLastStandardLayout(prev.layout_key);
        }
        return {
          ...prev,
          layout_key: "custom_html",
          custom_html: prev.custom_html.trim()
            ? prev.custom_html
            : DEFAULT_CUSTOM_HTML_STARTER,
          custom_css: prev.custom_css.trim()
            ? prev.custom_css
            : DEFAULT_CUSTOM_CSS_STARTER,
        };
      }
      return {
        ...prev,
        layout_key:
          prev.layout_key === "custom_html" ? lastStandardLayout : prev.layout_key,
      };
    });
  };

  const insertToken = (token: string) => {
    const el = customHtmlRef.current;
    if (!el) {
      setDraft((prev) => ({ ...prev, custom_html: `${prev.custom_html}\n${token}` }));
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const updated =
      el.value.slice(0, start) + token + el.value.slice(end);
    setDraft((prev) => ({ ...prev, custom_html: updated }));
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleSave = async () => {
    if (isPreset) {
      openCloneModal("clone");
      return;
    }
    setSaving(true);
    try {
      if (!selectedTemplate) {
        const created = await createInvoiceTemplate(draftPayload);
        setTemplates((prev) => [...prev, created]);
        applyTemplateToEditor(created);
        showToast("success", "تم إنشاء القالب وحفظه بنجاح");
      } else {
        const updated = await updateInvoiceTemplate(selectedTemplate.id, draftPayload);
        setTemplates((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t)),
        );
        applyTemplateToEditor(updated);
        showToast("success", "تم حفظ تعديلات القالب بنجاح");
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "تعذر حفظ تعديلات القالب",
      );
    } finally {
      setSaving(false);
    }
  };

  const openCloneModal = (mode: "clone" | "new") => {
    setCloneMode(mode);
    const meta = DOCUMENT_TYPE_MAP[documentType];
    setCloneName(
      mode === "clone"
        ? `نسخة من ${selectedTemplate?.name || meta.shortLabelAr}`
        : `قالب ${meta.shortLabelAr} جديد`,
    );
    setCloneModalOpen(true);
  };

  const handleConfirmCloneOrCreate = async () => {
    const trimmed = cloneName.trim();
    if (!trimmed) {
      showToast("error", "يرجى إدخال اسم واضح للقالب");
      return;
    }
    setActionBusy(true);
    try {
      let created: InvoiceTemplate;
      if (cloneMode === "clone" && selectedTemplate) {
        const cloned = await cloneInvoiceTemplate(selectedTemplate.id, {
          name: trimmed,
          description: draft.description.trim() || selectedTemplate.description,
        });
        // If user had unsaved edits on top of the preset, persist them onto the clone immediately
        if (isDirty) {
          created = await updateInvoiceTemplate(cloned.id, {
            ...draftPayload,
            name: trimmed,
          });
        } else {
          created = cloned;
        }
      } else {
        created = await createInvoiceTemplate({
          ...buildBlankDraft(documentType),
          document_type: documentType,
          name: trimmed,
          is_active: true,
        });
      }
      setTemplates((prev) => [...prev, created]);
      applyTemplateToEditor(created);
      setCloneModalOpen(false);
      showToast(
        "success",
        cloneMode === "clone"
          ? "تم استنساخ القالب — يمكنك الآن تعديله وحفظه بحرية"
          : "تم إنشاء القالب الجديد بنجاح",
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "تعذر إنشاء القالب",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSetDefault = async () => {
    if (!selectedTemplate) return;
    if (selectedTemplate.is_system_preset) {
      openCloneModal("clone");
      return;
    }
    setActionBusy(true);
    try {
      const updated = await setDefaultInvoiceTemplate(selectedTemplate.id);
      setTemplates((prev) =>
        prev.map((t) => ({
          ...t,
          is_default:
            t.document_type === updated.document_type && !t.is_system_preset
              ? t.id === updated.id
              : t.is_default,
        })),
      );
      showToast("success", "تم تعيين هذا القالب كافتراضي لهذا النوع من المستندات");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "تعذر تعيين القالب كافتراضي",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedTemplate || selectedTemplate.is_system_preset) return;
    setActionBusy(true);
    try {
      await deleteInvoiceTemplate(selectedTemplate.id);
      const remaining = templates.filter((t) => t.id !== selectedTemplate.id);
      setTemplates(remaining);
      setDeleteConfirmOpen(false);
      if (remaining.length > 0) {
        const next =
          remaining.find((t) => !t.is_system_preset && t.is_default) ||
          remaining[0];
        applyTemplateToEditor(next);
      } else {
        await loadTemplatesForType(documentType);
      }
      showToast("success", "تم حذف القالب بنجاح");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "تعذر حذف القالب",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenRealPdfPreview = () => {
    setMobilePane("preview");
    setPreviewMode("pdf");
    setPreviewRefreshTick((t) => t + 1);
  };

  // Compute paper preview dimensions accurately
  const paperMeta = PAPER_SIZE_MAP[draft.paper_size] ?? PAPER_SIZE_MAP["80mm"];
  const isThermal = draft.paper_size === "58mm" || draft.paper_size === "80mm";
  const isLandscape = !isThermal && draft.orientation === "landscape";
  const frameWidthPx = isLandscape
    ? paperMeta.previewMinHeightPx
    : paperMeta.previewWidthPx;
  const frameMinHeightPx = isLandscape
    ? paperMeta.previewWidthPx
    : paperMeta.previewMinHeightPx;
  const scaleFactor = zoom / 100;

  const dimensionBadge = isThermal
    ? `${paperMeta.widthMm}mm × تلقائي`
    : isLandscape
      ? `${paperMeta.heightMm} × ${paperMeta.widthMm} mm`
      : `${paperMeta.widthMm} × ${paperMeta.heightMm} mm`;

  const toggleSection = (key: AccordionKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const tokenGroups = [
    { key: "store", label: "المتجر" },
    { key: "document", label: "المستند" },
    { key: "party", label: "الطرف الثاني" },
    { key: "items", label: "الأصناف" },
    { key: "totals", label: "الإجماليات" },
    { key: "codes", label: "الرموز" },
  ] as const;

  return (
    <div dir="rtl" className={cn("flex flex-col bg-slate-50 dark:bg-slate-950", embedded ? "rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs" : "min-h-[calc(100dvh-4rem)]")}>
      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={cn(
            "fixed bottom-5 left-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold transition-all max-w-sm",
            toast.type === "success" &&
              "bg-[#0F4C3A] text-white border-[#0A3A2C]",
            toast.type === "error" &&
              "bg-rose-600 text-white border-rose-700",
            toast.type === "info" &&
              "bg-slate-900 text-white border-slate-700",
          )}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Top Studio Header */}
      <header className={cn("bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs", embedded ? "relative z-10" : "sticky top-0 z-30")}>
        <div className="px-4 sm:px-6 pt-3 pb-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!embedded && (
              <Link
                href="/admin/settings"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <ArrowRight className="size-4" />
                <span>الإعدادات</span>
              </Link>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  استوديو قوالب الفواتير والطباعة PDF
                </h2>
                {isDirty && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    تعديلات غير محفوظة
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {DOCUMENT_TYPE_MAP[documentType].descriptionAr}
              </p>
            </div>
          </div>

          {/* Primary Studio Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Template Selector */}
            <div className="relative min-w-[210px]">
              <select
                value={selectedId ?? ""}
                disabled={loadingList || templates.length === 0}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const found = templates.find((t) => t.id === id);
                  if (found) applyTemplateToEditor(found);
                }}
                aria-label="اختيار القالب"
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] disabled:opacity-60"
              >
                {templates.length === 0 && (
                  <option value="">
                    {loadingList ? "جاري التحميل..." : "قالب جديد"}
                  </option>
                )}
                {templates.map((tpl) => {
                  const badge = tpl.is_system_preset
                    ? "قالب جاهز"
                    : tpl.is_default
                      ? "افتراضي"
                      : "مخصص";
                  return (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} — [{tpl.paper_size} • {badge}]
                    </option>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              onClick={() => openCloneModal(selectedTemplate ? "clone" : "new")}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              {selectedTemplate ? <Copy className="size-3.5" /> : <Plus className="size-3.5" />}
              <span className="hidden sm:inline">استنساخ / جديد</span>
            </button>

            {selectedTemplate && !selectedTemplate.is_system_preset && (
              <>
                <button
                  type="button"
                  onClick={handleSetDefault}
                  disabled={actionBusy || selectedTemplate.is_default}
                  title={
                    selectedTemplate.is_default
                      ? "هذا القالب هو الافتراضي حالياً"
                      : "تعيين كافتراضي لهذا النوع"
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:cursor-default",
                    selectedTemplate.is_default
                      ? "border-[#0F4C3A]/30 bg-[#0F4C3A]/10 text-[#0F4C3A] dark:border-[#22C55E]/40 dark:bg-[#22C55E]/15 dark:text-[#4ADE80]"
                      : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-slate-700 dark:text-slate-200",
                  )}
                >
                  <Star
                    className={cn(
                      "size-3.5",
                      selectedTemplate.is_default && "fill-current",
                    )}
                  />
                  <span className="hidden md:inline">
                    {selectedTemplate.is_default ? "افتراضي" : "تعيين كافتراضي"}
                  </span>
                </button>

                {onOpenRevisions && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenRevisions({
                        id: selectedTemplate.id,
                        name: selectedTemplate.name,
                      })
                    }
                    disabled={actionBusy}
                    aria-label="سجل النسخ والتراجع"
                    title="سجل النسخ والتراجع"
                    className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <History className="size-3.5" />
                    <span className="hidden md:inline">سجل النسخ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  disabled={actionBusy}
                  aria-label="حذف القالب"
                  title="حذف القالب"
                  className="inline-flex items-center justify-center size-9 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                >
                  <Trash2 className="size-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleOpenRealPdfPreview}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#0F4C3A]/30 dark:border-[#22C55E]/40 bg-[#0F4C3A]/5 dark:bg-[#22C55E]/10 hover:bg-[#0F4C3A]/15 text-[#0F4C3A] dark:text-[#4ADE80] text-xs font-bold transition-colors cursor-pointer"
            >
              <FileCheck2 className="size-3.5" />
              <span className="hidden sm:inline">معاينة PDF حقيقي</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || actionBusy}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : isPreset ? (
                <Copy className="size-4" />
              ) : (
                <Save className="size-4" />
              )}
              <span>{isPreset ? "استنساخ وتخصيص" : "حفظ التعديلات"}</span>
            </button>
          </div>
        </div>

        {/* 9 Document Type Tabs */}
        <div className="px-4 sm:px-6 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 py-1.5 min-w-max">
            {DOCUMENT_TYPES.map((dt) => {
              const Icon = DOC_ICONS[dt.value];
              const active = dt.value === documentType;
              return (
                <button
                  key={dt.value}
                  type="button"
                  onClick={() => setDocumentType(dt.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer",
                    active
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{dt.shortLabelAr}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Mobile Pane Switcher */}
      <div className="lg:hidden flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setMobilePane("controls")}
          className={cn(
            "flex-1 h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors",
            mobilePane === "controls"
              ? "bg-[#0F4C3A] text-white"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
          )}
        >
          <Sliders className="size-3.5" />
          الإعدادات والتخصيص
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={cn(
            "flex-1 h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors",
            mobilePane === "preview"
              ? "bg-[#0F4C3A] text-white"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
          )}
        >
          <Eye className="size-3.5" />
          المعاينة الحية
        </button>
      </div>

      {/* Main Split Studio */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[440px_1fr] xl:grid-cols-[470px_1fr] min-h-0">
        {/* RIGHT PANEL (in RTL): Controls */}
        <aside
          className={cn(
            "bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto p-4 space-y-4 lg:max-h-[calc(100dvh-10.25rem)]",
            mobilePane !== "controls" && "hidden lg:block",
          )}
        >
          {listError && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <p className="font-bold">تنبيه أثناء تحميل القوالب</p>
                <p className="text-[11px] opacity-90">{listError}</p>
              </div>
              <button
                type="button"
                onClick={() => loadTemplatesForType(documentType)}
                className="text-[11px] underline font-bold shrink-0 cursor-pointer"
              >
                إعادة
              </button>
            </div>
          )}

          {/* Preset Read-Only Notice */}
          {selectedTemplate?.is_system_preset && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-xs text-amber-900 dark:text-amber-200">
              <Lock className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1.5 flex-1">
                <p className="font-bold">قالب نظام جاهز (للقراءة فقط)</p>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  يمكنك تجربة التعديلات هنا مباشرة في المعاينة الحية، وعند الرغبة في حفظها اضغط على
                  <strong> استنساخ وتخصيص</strong> لإنشاء نسخة خاصة بمتجرك.
                </p>
                <button
                  type="button"
                  onClick={() => openCloneModal("clone")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Copy className="size-3" />
                  استنساخ هذا القالب الآن
                </button>
              </div>
            </div>
          )}

          {/* Template Meta Card */}
          <section className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <LayoutGrid className="size-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                بيانات القالب وإعدادات الورق
              </h2>
              {selectedTemplate && (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold",
                    selectedTemplate.is_system_preset
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                      : selectedTemplate.is_default
                        ? "bg-[#0F4C3A]/15 text-[#0F4C3A] dark:bg-[#22C55E]/20 dark:text-[#4ADE80]"
                        : "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300",
                  )}
                >
                  {selectedTemplate.is_system_preset
                    ? "قالب جاهز"
                    : selectedTemplate.is_default
                      ? "افتراضي"
                      : "مخصص"}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  اسم القالب
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="مثال: فاتورة مبيعات ضريبية A4"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  وصف مختصر (اختياري)
                </label>
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="يظهر عند اختيار القالب أثناء الطباعة"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                />
              </div>
            </div>

            {/* Paper Size Selector */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                مقاس الورق
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PAPER_SIZES.map((ps) => {
                  const active = draft.paper_size === ps.value;
                  return (
                    <button
                      key={ps.value}
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          paper_size: ps.value,
                          orientation:
                            ps.value === "58mm" || ps.value === "80mm"
                              ? "portrait"
                              : p.orientation,
                        }))
                      }
                      className={cn(
                        "rounded-lg border p-2 text-center transition-all cursor-pointer",
                        active
                          ? "border-[#0F4C3A] bg-[#0F4C3A] text-white shadow-xs"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#0F4C3A]/50",
                      )}
                    >
                      <div className="text-xs font-black font-mono">{ps.label}</div>
                      <div
                        className={cn(
                          "text-[9px] mt-0.5 truncate",
                          active ? "text-white/80" : "text-slate-400",
                        )}
                      >
                        {ps.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Orientation + Language Mode */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  الاتجاه
                </label>
                <select
                  value={draft.orientation}
                  disabled={isThermal}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      orientation: e.target.value as Orientation,
                    }))
                  }
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100 disabled:opacity-50"
                >
                  {ORIENTATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  لغة المستند
                </label>
                <select
                  value={draft.language_mode}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      language_mode: e.target.value as LanguageMode,
                    }))
                  }
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                >
                  {LANGUAGE_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.labelAr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Layout Key */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نمط التصميم الأساسي
              </label>
              <select
                value={draft.layout_key}
                onChange={(e) => {
                  const key = e.target.value as LayoutKey;
                  setDraft((p) => ({
                    ...p,
                    layout_key: key,
                    custom_html:
                      key === "custom_html" && !p.custom_html.trim()
                        ? DEFAULT_CUSTOM_HTML_STARTER
                        : p.custom_html,
                    custom_css:
                      key === "custom_html" && !p.custom_css.trim()
                        ? DEFAULT_CUSTOM_CSS_STARTER
                        : p.custom_css,
                  }));
                  if (key === "custom_html") {
                    setEditorMode("code");
                  } else {
                    setEditorMode("visual");
                    setLastStandardLayout(key);
                  }
                }}
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
              >
                {LAYOUT_KEY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.labelAr} — {opt.descriptionAr}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Visual vs Custom HTML/CSS Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleModeSwitch("visual")}
              className={cn(
                "h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                editorMode === "visual"
                  ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100",
              )}
            >
              <Sparkles className="size-3.5" />
              <span>التخصيص المرئي</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("code")}
              className={cn(
                "h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                editorMode === "code"
                  ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100",
              )}
            >
              <Code2 className="size-3.5" />
              <span>HTML/CSS مخصص</span>
            </button>
          </div>

          {editorMode === "visual" ? (
            <div className="space-y-2.5 pb-6">
              {/* 1. Branding */}
              <AccordionSection
                sectionKey="branding"
                title="1. الهوية والشعار والألوان"
                icon={Palette}
                isOpen={openSection === "branding"}
                onToggle={toggleSection}
              >
                <ToggleRow
                  label="إظهار شعار المتجر"
                  checked={draft.config_json.branding.show_logo}
                  onChange={(v) => updateConfig("branding", "show_logo", v)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      نسخة الشعار
                    </label>
                    <select
                      value={draft.config_json.branding.logo_variant}
                      onChange={(e) =>
                        updateConfig(
                          "branding",
                          "logo_variant",
                          e.target.value as LogoVariant,
                        )
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                    >
                      {LOGO_VARIANT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.labelAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      موضع الشعار
                    </label>
                    <select
                      value={draft.config_json.branding.logo_position}
                      onChange={(e) =>
                        updateConfig(
                          "branding",
                          "logo_position",
                          e.target.value as LogoPosition,
                        )
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                    >
                      {LOGO_POSITION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.labelAr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>ارتفاع الشعار</span>
                    <span className="font-mono">
                      {draft.config_json.branding.logo_height_px}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={140}
                    step={2}
                    value={draft.config_json.branding.logo_height_px}
                    onChange={(e) =>
                      updateConfig(
                        "branding",
                        "logo_height_px",
                        Number(e.target.value),
                      )
                    }
                    className="w-full accent-[#0F4C3A]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <ColorInput
                    label="اللون الرئيسي"
                    value={draft.config_json.branding.accent_color}
                    onChange={(v) => updateConfig("branding", "accent_color", v)}
                  />
                  <ColorInput
                    label="لون النص"
                    value={draft.config_json.branding.text_color}
                    onChange={(v) => updateConfig("branding", "text_color", v)}
                  />
                  <ColorInput
                    label="لون ثانوي"
                    value={draft.config_json.branding.muted_color}
                    onChange={(v) => updateConfig("branding", "muted_color", v)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      نوع الخط
                    </label>
                    <select
                      value={draft.config_json.branding.font_family}
                      onChange={(e) =>
                        updateConfig(
                          "branding",
                          "font_family",
                          e.target.value as FontFamily,
                        )
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                    >
                      {FONT_FAMILY_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.labelAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      حجم الخط الأساسي (px)
                    </label>
                    <input
                      type="number"
                      min={8}
                      max={20}
                      value={draft.config_json.branding.base_font_size_px}
                      onChange={(e) =>
                        updateConfig(
                          "branding",
                          "base_font_size_px",
                          Number(e.target.value) || 12,
                        )
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </AccordionSection>

              {/* 2. Page & Margins */}
              <AccordionSection
                sectionKey="page"
                title="2. الصفحة والهوامش والعلامة المائية"
                icon={AlignLeft}
                isOpen={openSection === "page"}
                onToggle={toggleSection}
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ["margin_top_mm", "أعلى (mm)"],
                      ["margin_right_mm", "يمين (mm)"],
                      ["margin_bottom_mm", "أسفل (mm)"],
                      ["margin_left_mm", "يسار (mm)"],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step={1}
                        value={draft.config_json.page[field]}
                        onChange={(e) =>
                          updateConfig("page", field, Number(e.target.value) || 0)
                        }
                        className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
                <ToggleRow
                  label="إظهار علامة مائية"
                  checked={draft.config_json.page.show_watermark}
                  onChange={(v) => updateConfig("page", "show_watermark", v)}
                />
                {draft.config_json.page.show_watermark && (
                  <input
                    type="text"
                    value={draft.config_json.page.watermark_text}
                    onChange={(e) =>
                      updateConfig("page", "watermark_text", e.target.value)
                    }
                    placeholder="مثال: نسخة / مدفوعة / مسودة"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                  />
                )}
              </AccordionSection>

              {/* 3. Header */}
              <AccordionSection
                sectionKey="header"
                title="3. الترويسة وبيانات المتجر"
                icon={FileText}
                isOpen={openSection === "header"}
                onToggle={toggleSection}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      العنوان بالعربية
                    </label>
                    <input
                      type="text"
                      value={draft.config_json.header.title_ar}
                      onChange={(e) =>
                        updateConfig("header", "title_ar", e.target.value)
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      العنوان بالإنجليزية
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.config_json.header.title_en}
                      onChange={(e) =>
                        updateConfig("header", "title_en", e.target.value)
                      }
                      className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
                    />
                  </div>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <ToggleRow
                    label="اسم المتجر"
                    checked={draft.config_json.header.show_store_name}
                    onChange={(v) => updateConfig("header", "show_store_name", v)}
                  />
                  <ToggleRow
                    label="اسم الفرع"
                    checked={draft.config_json.header.show_branch}
                    onChange={(v) => updateConfig("header", "show_branch", v)}
                  />
                  <ToggleRow
                    label="الرقم الضريبي"
                    checked={draft.config_json.header.show_tax_number}
                    onChange={(v) => updateConfig("header", "show_tax_number", v)}
                  />
                  <ToggleRow
                    label="السجل التجاري"
                    checked={draft.config_json.header.show_commercial_register}
                    onChange={(v) =>
                      updateConfig("header", "show_commercial_register", v)
                    }
                  />
                  <ToggleRow
                    label="العنوان الوطني / التفصيلي"
                    checked={draft.config_json.header.show_address}
                    onChange={(v) => updateConfig("header", "show_address", v)}
                  />
                  <ToggleRow
                    label="رقم الهاتف"
                    checked={draft.config_json.header.show_phone}
                    onChange={(v) => updateConfig("header", "show_phone", v)}
                  />
                  <ToggleRow
                    label="البريد الإلكتروني"
                    checked={draft.config_json.header.show_email}
                    onChange={(v) => updateConfig("header", "show_email", v)}
                  />
                </div>
              </AccordionSection>

              {/* 4. Meta */}
              <AccordionSection
                sectionKey="meta"
                title="4. بيانات المستند والطرف الثاني"
                icon={ClipboardCheck}
                isOpen={openSection === "meta"}
                onToggle={toggleSection}
              >
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <ToggleRow
                    label="رقم المستند"
                    checked={draft.config_json.meta.show_document_number}
                    onChange={(v) =>
                      updateConfig("meta", "show_document_number", v)
                    }
                  />
                  <ToggleRow
                    label="التاريخ والوقت"
                    checked={draft.config_json.meta.show_date_time}
                    onChange={(v) => updateConfig("meta", "show_date_time", v)}
                  />
                  <ToggleRow
                    label="اسم الكاشير / الموظف"
                    checked={draft.config_json.meta.show_cashier}
                    onChange={(v) => updateConfig("meta", "show_cashier", v)}
                  />
                  <ToggleRow
                    label="اسم العميل / المورد"
                    checked={draft.config_json.meta.show_party_name}
                    onChange={(v) => updateConfig("meta", "show_party_name", v)}
                  />
                  <ToggleRow
                    label="هاتف العميل / المورد"
                    checked={draft.config_json.meta.show_party_phone}
                    onChange={(v) => updateConfig("meta", "show_party_phone", v)}
                  />
                  <ToggleRow
                    label="عنوان العميل / المورد"
                    checked={draft.config_json.meta.show_party_address}
                    onChange={(v) => updateConfig("meta", "show_party_address", v)}
                  />
                  <ToggleRow
                    label="الرقم الضريبي للطرف الثاني"
                    checked={draft.config_json.meta.show_party_tax_number}
                    onChange={(v) =>
                      updateConfig("meta", "show_party_tax_number", v)
                    }
                  />
                  <ToggleRow
                    label="طريقة الدفع"
                    checked={draft.config_json.meta.show_payment_method}
                    onChange={(v) => updateConfig("meta", "show_payment_method", v)}
                  />
                  <ToggleRow
                    label="مصدر الطلب / القناة"
                    checked={draft.config_json.meta.show_source}
                    onChange={(v) => updateConfig("meta", "show_source", v)}
                  />
                </div>
              </AccordionSection>

              {/* 5. Items Table */}
              <AccordionSection
                sectionKey="items_table"
                title="5. أعمدة جدول الأصناف"
                icon={Table2}
                isOpen={openSection === "items_table"}
                onToggle={toggleSection}
              >
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <ToggleRow
                    label="الرقم التسلسلي (#)"
                    checked={draft.config_json.items_table.show_index}
                    onChange={(v) => updateConfig("items_table", "show_index", v)}
                  />
                  <ToggleRow
                    label="رمز الصنف / الباركود (SKU)"
                    checked={draft.config_json.items_table.show_sku_barcode}
                    onChange={(v) =>
                      updateConfig("items_table", "show_sku_barcode", v)
                    }
                  />
                  <ToggleRow
                    label="الوحدة"
                    checked={draft.config_json.items_table.show_unit}
                    onChange={(v) => updateConfig("items_table", "show_unit", v)}
                  />
                  <ToggleRow
                    label="الكمية"
                    checked={draft.config_json.items_table.show_quantity}
                    onChange={(v) =>
                      updateConfig("items_table", "show_quantity", v)
                    }
                  />
                  <ToggleRow
                    label="سعر الوحدة"
                    checked={draft.config_json.items_table.show_unit_price}
                    onChange={(v) =>
                      updateConfig("items_table", "show_unit_price", v)
                    }
                  />
                  <ToggleRow
                    label="الخصم"
                    checked={draft.config_json.items_table.show_discount}
                    onChange={(v) =>
                      updateConfig("items_table", "show_discount", v)
                    }
                  />
                  <ToggleRow
                    label="عمود الضريبة"
                    checked={draft.config_json.items_table.show_tax_column}
                    onChange={(v) =>
                      updateConfig("items_table", "show_tax_column", v)
                    }
                  />
                  <ToggleRow
                    label="إجمالي السطر"
                    checked={draft.config_json.items_table.show_line_total}
                    onChange={(v) =>
                      updateConfig("items_table", "show_line_total", v)
                    }
                  />
                  <ToggleRow
                    label="ملاحظات الصنف / رقم المشترك"
                    checked={draft.config_json.items_table.show_item_notes}
                    onChange={(v) =>
                      updateConfig("items_table", "show_item_notes", v)
                    }
                  />
                </div>
              </AccordionSection>

              {/* 6. Totals */}
              <AccordionSection
                sectionKey="totals"
                title="6. الإجماليات والضريبة"
                icon={Calculator}
                isOpen={openSection === "totals"}
                onToggle={toggleSection}
              >
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <ToggleRow
                    label="المجموع الفرعي"
                    checked={draft.config_json.totals.show_subtotal}
                    onChange={(v) => updateConfig("totals", "show_subtotal", v)}
                  />
                  <ToggleRow
                    label="إجمالي الخصم"
                    checked={draft.config_json.totals.show_discount}
                    onChange={(v) => updateConfig("totals", "show_discount", v)}
                  />
                  <ToggleRow
                    label="رسوم التوصيل"
                    checked={draft.config_json.totals.show_delivery_fee}
                    onChange={(v) =>
                      updateConfig("totals", "show_delivery_fee", v)
                    }
                  />
                  <ToggleRow
                    label="تفاصيل الضريبة"
                    checked={draft.config_json.totals.show_tax_breakdown}
                    onChange={(v) =>
                      updateConfig("totals", "show_tax_breakdown", v)
                    }
                  />
                  <ToggleRow
                    label="الإجمالي النهائي"
                    checked={draft.config_json.totals.show_grand_total}
                    onChange={(v) =>
                      updateConfig("totals", "show_grand_total", v)
                    }
                  />
                  <ToggleRow
                    label="المبلغ كتابةً (التفقيط)"
                    checked={draft.config_json.totals.show_amount_in_words}
                    onChange={(v) =>
                      updateConfig("totals", "show_amount_in_words", v)
                    }
                  />
                  <ToggleRow
                    label="المدفوع والباقي"
                    checked={draft.config_json.totals.show_paid_and_change}
                    onChange={(v) =>
                      updateConfig("totals", "show_paid_and_change", v)
                    }
                  />
                  <ToggleRow
                    label="المتبقي آجل"
                    checked={draft.config_json.totals.show_remaining_credit}
                    onChange={(v) =>
                      updateConfig("totals", "show_remaining_credit", v)
                    }
                  />
                </div>
              </AccordionSection>

              {/* 7. QR & Barcode */}
              <AccordionSection
                sectionKey="codes"
                title="7. رمز QR والباركود"
                icon={QrCode}
                isOpen={openSection === "codes"}
                onToggle={toggleSection}
              >
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    وضع رمز QR
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {QR_MODE_OPTIONS.map((opt) => {
                      const active = draft.config_json.codes.qr_mode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateConfig("codes", "qr_mode", opt.value as QrMode)}
                          className={cn(
                            "flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-right transition-colors cursor-pointer",
                            active
                              ? "border-[#0F4C3A] bg-[#0F4C3A]/10 dark:border-[#22C55E] dark:bg-[#22C55E]/15"
                              : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800",
                          )}
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              {opt.labelAr}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {opt.descriptionAr}
                            </div>
                          </div>
                          {active && (
                            <Check className="size-4 text-[#0F4C3A] dark:text-[#22C55E] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {draft.config_json.codes.qr_mode !== "none" && (
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <span>حجم رمز QR</span>
                      <span className="font-mono">
                        {draft.config_json.codes.qr_size_px}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={160}
                      step={4}
                      value={draft.config_json.codes.qr_size_px}
                      onChange={(e) =>
                        updateConfig("codes", "qr_size_px", Number(e.target.value))
                      }
                      className="w-full accent-[#0F4C3A]"
                    />
                  </div>
                )}
                <ToggleRow
                  label="إظهار باركود المستند (Code128)"
                  checked={draft.config_json.codes.show_document_barcode}
                  onChange={(v) =>
                    updateConfig("codes", "show_document_barcode", v)
                  }
                />
              </AccordionSection>

              {/* 8. Footer, Stamp & Signatures */}
              <AccordionSection
                sectionKey="footer"
                title="8. التذييل والختم والتوقيعات"
                icon={Stamp}
                isOpen={openSection === "footer"}
                onToggle={toggleSection}
              >
                <ToggleRow
                  label="إظهار نص تذييل الإيصال من الإعدادات"
                  checked={draft.config_json.footer.show_receipt_footer}
                  onChange={(v) =>
                    updateConfig("footer", "show_receipt_footer", v)
                  }
                />
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    ملاحظة تذييل مخصصة لهذا القالب
                  </label>
                  <textarea
                    rows={2}
                    value={draft.config_json.footer.custom_footer_note}
                    onChange={(e) =>
                      updateConfig("footer", "custom_footer_note", e.target.value)
                    }
                    placeholder="تظهر أسفل الإيصال أو الفاتورة..."
                    className="w-full mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                  />
                </div>
                <ToggleRow
                  label="ملخص سياسة الاستبدال والاسترجاع"
                  checked={draft.config_json.footer.show_return_policy_summary}
                  onChange={(v) =>
                    updateConfig("footer", "show_return_policy_summary", v)
                  }
                />
                <ToggleRow
                  label="الشروط والأحكام"
                  checked={draft.config_json.footer.show_terms}
                  onChange={(v) => updateConfig("footer", "show_terms", v)}
                />
                <ToggleRow
                  label="إظهار الختم الرسمي للمتجر"
                  checked={draft.config_json.footer.show_stamp}
                  onChange={(v) => updateConfig("footer", "show_stamp", v)}
                />
                <ToggleRow
                  label="إظهار خانات التوقيع"
                  checked={draft.config_json.footer.show_signatures}
                  onChange={(v) => updateConfig("footer", "show_signatures", v)}
                />
                {draft.config_json.footer.show_signatures && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">
                        تسمية التوقيع الأيمن
                      </label>
                      <input
                        type="text"
                        value={draft.config_json.footer.signature_right_label}
                        onChange={(e) =>
                          updateConfig(
                            "footer",
                            "signature_right_label",
                            e.target.value,
                          )
                        }
                        className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">
                        تسمية التوقيع الأيسر
                      </label>
                      <input
                        type="text"
                        value={draft.config_json.footer.signature_left_label}
                        onChange={(e) =>
                          updateConfig(
                            "footer",
                            "signature_left_label",
                            e.target.value,
                          )
                        }
                        className="w-full h-8 mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </AccordionSection>
            </div>
          ) : (
            /* Custom HTML / CSS Advanced Editor */
            <div className="space-y-3 pb-6">
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed">
                <strong>وضع HTML/CSS الآمن:</strong> يدعم القالب متغيرات{" "}
                <code className="font-mono bg-white/70 dark:bg-slate-900 px-1 rounded">
                  {"{{token}}"}
                </code>{" "}
                وحلقات{" "}
                <code className="font-mono bg-white/70 dark:bg-slate-900 px-1 rounded">
                  {"{{#items}}...{{/items}}"}
                </code>
                . يقوم الخادم تلقائياً بإزالة أي سكربتات أو روابط خارجية لحماية النظام.
              </div>

              {/* Token Helper Chips */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    متغيرات سريعة (انقر للإدراج)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        custom_html: DEFAULT_CUSTOM_HTML_STARTER,
                        custom_css: DEFAULT_CUSTOM_CSS_STARTER,
                      }))
                    }
                    className="text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    إدراج نموذج افتراضي
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pl-1">
                  {tokenGroups.map((group) => (
                    <div key={group.key} className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {group.label}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {CUSTOM_HTML_TOKENS.filter((t) => t.group === group.key).map(
                          (chip) => (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => insertToken(chip.token)}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A] hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] text-[10px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                              title={chip.token}
                            >
                              {chip.label}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  كود HTML
                </label>
                <textarea
                  ref={customHtmlRef}
                  dir="ltr"
                  spellCheck={false}
                  rows={14}
                  value={draft.custom_html}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, custom_html: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-200 p-3 font-mono text-[11px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#22C55E]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  تنسيقات CSS (مقيّدة بالقالب)
                </label>
                <textarea
                  dir="ltr"
                  spellCheck={false}
                  rows={10}
                  value={draft.custom_css}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, custom_css: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-sky-200 p-3 font-mono text-[11px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#22C55E]"
                />
              </div>
            </div>
          )}
        </aside>

        {/* LEFT PANEL (in RTL): Live Preview */}
        <main
          className={cn(
            "flex flex-col min-w-0 bg-slate-200/70 dark:bg-slate-950 lg:max-h-[calc(100dvh-10.25rem)] overflow-hidden",
            mobilePane !== "preview" && "hidden lg:flex",
          )}
        >
          {/* Preview Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 backdrop-blur-xs">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setPreviewMode("html")}
                className={cn(
                  "h-8 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer",
                  previewMode === "html"
                    ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                    : "text-slate-600 dark:text-slate-400",
                )}
              >
                <Eye className="size-3.5" />
                <span>معاينة فورية (HTML)</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("pdf")}
                className={cn(
                  "h-8 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer",
                  previewMode === "pdf"
                    ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                    : "text-slate-600 dark:text-slate-400",
                )}
              >
                <FileCheck2 className="size-3.5" />
                <span>معاينة PDF الفعلي</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {dimensionBadge}
              </span>

              {previewMode === "html" && (
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 25))}
                    aria-label="تصغير"
                    className="size-7 rounded flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                  >
                    <ZoomOut className="size-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold px-1.5 text-slate-700 dark:text-slate-200 min-w-[42px] text-center">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(125, z + 25))}
                    aria-label="تكبير"
                    className="size-7 rounded flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                  >
                    <ZoomIn className="size-3.5" />
                  </button>
                </div>
              )}

              {previewMode === "pdf" && pdfBlob && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      downloadPdfBlob(
                        pdfBlob,
                        `preview-${documentType}-${draft.paper_size}.pdf`,
                      )
                    }
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    <span className="hidden sm:inline">تحميل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      printPdfBlob(pdfBlob).catch((err) =>
                        showToast(
                          "error",
                          err instanceof Error ? err.message : "تعذر الطباعة",
                        ),
                      );
                    }}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#0F4C3A] text-white text-xs font-bold hover:bg-[#0A3A2C] cursor-pointer"
                  >
                    <Printer className="size-3.5" />
                    <span className="hidden sm:inline">طباعة</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setPreviewRefreshTick((t) => t + 1)}
                disabled={htmlPreviewLoading || pdfPreviewLoading}
                title="تحديث المعاينة"
                className="size-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={cn(
                    "size-3.5",
                    (htmlPreviewLoading || pdfPreviewLoading) && "animate-spin",
                  )}
                />
              </button>
            </div>
          </div>

          {/* Preview Canvas */}
          {previewMode === "html" ? (
            <div className="relative flex-1 overflow-auto p-6 flex items-start justify-center">
              {htmlPreviewLoading && (
                <div className="fixed lg:absolute top-14 left-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-[11px] font-bold shadow-lg">
                  <Loader2 className="size-3.5 animate-spin" />
                  جاري تحديث المعاينة...
                </div>
              )}

              {htmlPreviewError ? (
                <div className="m-auto max-w-md text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
                  <div className="size-11 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                    <AlertCircle className="size-5" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    تعذر توليد المعاينة الفورية
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {htmlPreviewError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewRefreshTick((t) => t + 1)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    إعادة المحاولة
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    width: `${frameWidthPx * scaleFactor}px`,
                    minHeight: `${frameMinHeightPx * scaleFactor}px`,
                  }}
                  className="shrink-0 relative"
                >
                  <div
                    style={{
                      width: `${frameWidthPx}px`,
                      minHeight: `${frameMinHeightPx}px`,
                      transform: `scale(${scaleFactor})`,
                      transformOrigin: "top center",
                    }}
                    className="bg-white rounded-md shadow-2xl border border-slate-300 dark:border-slate-700 overflow-hidden"
                  >
                    {previewHtml ? (
                      <iframe
                        title="معاينة قالب الفاتورة"
                        srcDoc={previewHtml}
                        sandbox=""
                        style={{
                          width: "100%",
                          height: `${frameMinHeightPx}px`,
                        }}
                        className="border-0 bg-white block"
                      />
                    ) : (
                      <div className="h-[460px] flex flex-col items-center justify-center text-slate-400 gap-2">
                        <Loader2 className="size-6 animate-spin text-[#0F4C3A]" />
                        <span className="text-xs font-semibold">
                          جاري تحضير المعاينة الأولى...
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="relative flex-1 overflow-hidden">
              {pdfPreviewLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/80 dark:bg-slate-950/80 backdrop-blur-[2px]">
                  <Loader2 className="size-8 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    جاري توليد ملف PDF تجريبي من الخادم...
                  </p>
                </div>
              )}

              {!pdfPreviewLoading && pdfPreviewError && (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
                  <div className="size-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                    <AlertCircle className="size-6" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    تعذر توليد PDF التجريبي
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                    {pdfPreviewError}
                  </p>
                  <button
                    type="button"
                    onClick={fetchLivePdfPreview}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    إعادة المحاولة
                  </button>
                </div>
              )}

              {!pdfPreviewError && pdfUrl && (
                <iframe
                  key={pdfUrl}
                  src={`${pdfUrl}#toolbar=1&navpanes=0`}
                  title="معاينة PDF الفعلي"
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Clone / New Template Modal */}
      {cloneModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setCloneModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {cloneMode === "clone"
                  ? "استنساخ وتخصيص القالب"
                  : "إنشاء قالب جديد"}
              </h3>
              <button
                type="button"
                onClick={() => setCloneModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                disabled={!selectedTemplate}
                onClick={() => setCloneMode("clone")}
                className={cn(
                  "h-8 rounded-md text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer",
                  cloneMode === "clone"
                    ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                    : "text-slate-600 dark:text-slate-400",
                )}
              >
                استنساخ الحالي
              </button>
              <button
                type="button"
                onClick={() => setCloneMode("new")}
                className={cn(
                  "h-8 rounded-md text-xs font-bold transition-colors cursor-pointer",
                  cloneMode === "new"
                    ? "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] shadow-xs"
                    : "text-slate-600 dark:text-slate-400",
                )}
              >
                قالب افتراضي جديد
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                اسم القالب الجديد
              </label>
              <input
                type="text"
                autoFocus
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleConfirmCloneOrCreate();
                }}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCloneModalOpen(false)}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmCloneOrCreate}
                disabled={actionBusy}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {actionBusy && <Loader2 className="size-3.5 animate-spin" />}
                <span>{cloneMode === "clone" ? "استنساخ وبدء التعديل" : "إنشاء القالب"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmOpen && selectedTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setDeleteConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 text-center"
          >
            <div className="size-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="size-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                تأكيد حذف القالب
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                هل أنت متأكد من حذف القالب{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {selectedTemplate.name}
                </strong>
                ؟ لا يمكن التراجع عن هذا الإجراء.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="flex-1 h-10 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={actionBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {actionBusy && <Loader2 className="size-3.5 animate-spin" />}
                <span>حذف نهائي</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function InvoiceTemplatesStudio({
  embedded = false,
  docType = null,
  revisionRefreshSignal = 0,
  onOpenRevisions,
}: InvoiceTemplatesStudioProps) {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="h-[calc(100dvh-12rem)] flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400"
        >
          <Loader2 className="size-7 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
          <span className="text-xs font-bold">جاري تحميل استوديو قوالب الفواتير...</span>
        </div>
      }
    >
      <InvoiceTemplatesStudioInner
        embedded={embedded}
        docType={docType}
        revisionRefreshSignal={revisionRefreshSignal}
        onOpenRevisions={onOpenRevisions}
      />
    </Suspense>
  );
}

export default InvoiceTemplatesStudio;
