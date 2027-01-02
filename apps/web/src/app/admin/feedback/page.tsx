"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bug,
  Lightbulb,
  Sparkles,
  Send,
  Paperclip,
  X,
  ChevronDown,
  ChevronUp,
  ThumbsUp,
  Building2,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  MessageSquarePlus,
  ListChecks,
  ShieldCheck,
  Lock,
  Globe,
  ArrowRight,
  Loader2,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ALLOWED_FEEDBACK_IMAGE_MIMES,
  FEEDBACK_AUTHOR_TYPE_LABELS,
  FEEDBACK_IMPACT_AREA_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_STATUS_LABELS,
  FEEDBACK_TYPE_LABELS,
  MAX_FEEDBACK_ATTACHMENTS,
  MAX_FEEDBACK_ATTACHMENT_BYTES,
  buildSanitizedClientContext,
  formatBytes,
  getMerchantFeedback,
  listMerchantFeedbacks,
  submitMerchantFeedback,
  toggleFeedbackVote,
  type FeedbackContextInfo,
  type FeedbackImpactArea,
  type FeedbackSeverity,
  type FeedbackStatus,
  type FeedbackType,
  type MerchantFeedbackItem,
} from "@/lib/feedback-api";
import {
  FeedbackImpactAreaBadge,
  FeedbackSeverityBadge,
  FeedbackStatusBadge,
  FeedbackTypeBadge,
  FeedbackVisibilityBadge,
  formatFeedbackDate,
  formatPriorityScore,
} from "@/components/feedback/FeedbackBadges";
import { FeedbackTabs } from "@/components/feedback/FeedbackTabs";
import { PrivateAttachmentGallery } from "@/components/feedback/PrivateAttachmentGallery";

type PageTab = "new" | "mine";

interface LocalAttachment {
  id: string;
  file: File;
  previewUrl: string;
}

const TYPE_OPTIONS: Array<{
  value: FeedbackType;
  label: string;
  hint: string;
  icon: typeof Bug;
}> = [
  {
    value: "bug",
    label: FEEDBACK_TYPE_LABELS.bug,
    hint: "خطأ أو سلوك غير متوقع يعيق العمل",
    icon: Bug,
  },
  {
    value: "feature_request",
    label: FEEDBACK_TYPE_LABELS.feature_request,
    hint: "وظيفة جديدة تضيف قيمة لمتجرك",
    icon: Lightbulb,
  },
  {
    value: "improvement",
    label: FEEDBACK_TYPE_LABELS.improvement,
    hint: "تطوير سرعة أو سهولة شاشة حالية",
    icon: Sparkles,
  },
];

const IMPACT_AREA_ENTRIES = Object.entries(FEEDBACK_IMPACT_AREA_LABELS) as Array<
  [FeedbackImpactArea, string]
>;
const SEVERITY_ENTRIES = Object.entries(FEEDBACK_SEVERITY_LABELS) as Array<
  [FeedbackSeverity, string]
>;
const STATUS_ENTRIES = Object.entries(FEEDBACK_STATUS_LABELS) as Array<
  [FeedbackStatus, string]
>;

export default function AdminFeedbackPage() {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const highlightId = useMemo(() => {
    if (!isClient) return null;
    const raw = new URLSearchParams(window.location.search).get("highlight");
    return raw && /^\d+$/.test(raw) ? Number(raw) : null;
  }, [isClient]);
  const [tabOverride, setTabOverride] = useState<PageTab | null>(null);
  const activeTab: PageTab = tabOverride ?? (highlightId ? "mine" : "new");
  const setActiveTab = useCallback((next: PageTab) => {
    setTabOverride(next);
  }, []);
  const highlightHandledRef = useRef<number | null>(null);

  // Form state
  const [type, setType] = useState<FeedbackType>("bug");
  const [impactArea, setImpactArea] = useState<FeedbackImpactArea>("pos");
  const [severity, setSeverity] = useState<FeedbackSeverity>("major");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<LocalAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [includeContext, setIncludeContext] = useState(true);
  const [contextOpen, setContextOpen] = useState(false);
  const clientContext: FeedbackContextInfo = useMemo(
    () => (isClient ? buildSanitizedClientContext() : {}),
    [isClient],
  );
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentsRef = useRef<LocalAttachment[]>([]);

  // List state
  const [items, setItems] = useState<MerchantFeedbackItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedListKey, setLoadedListKey] = useState<string | null>(null);
  const [votingId, setVotingId] = useState<number | null>(null);

  const listRequestKey = `${statusFilter}|${typeFilter}|${refreshTick}`;
  const loadingList = activeTab === "mine" && loadedListKey !== listRequestKey;

  // Detail Drawer state
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MerchantFeedbackItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Toast feedback
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const loadList = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (activeTab !== "mine") return;
    let cancelled = false;

    listMerchantFeedbacks({
      status: statusFilter !== "all" ? statusFilter : undefined,
      type: typeFilter !== "all" ? typeFilter : undefined,
    })
      .then((data) => {
        if (cancelled) return;
        setItems(Array.isArray(data) ? data : []);
        setListError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "تعذر تحميل البلاغات";
        setListError(msg);
      })
      .finally(() => {
        if (cancelled) return;
        setLoadedListKey(listRequestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, statusFilter, typeFilter, listRequestKey]);

  useEffect(() => {
    if (!highlightId || highlightHandledRef.current === highlightId) return;
    highlightHandledRef.current = highlightId;
    let cancelled = false;

    getMerchantFeedback(highlightId)
      .then((fresh) => {
        if (cancelled) return;
        setSelectedId(fresh.id);
        setSelectedDetail(fresh);
        setDetailError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setBanner({
          kind: "error",
          message: err instanceof Error ? err.message : "تعذر فتح البلاغ المحدد.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [highlightId]);

  const openDetail = useCallback(async (item: MerchantFeedbackItem) => {
    setSelectedId(item.id);
    setSelectedDetail(item);
    setDetailError(null);
    setLoadingDetail(true);
    try {
      const fresh = await getMerchantFeedback(item.id);
      setSelectedDetail(fresh);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "تعذر جلب تفاصيل البلاغ");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleFilesSelected = (fileList: FileList | null) => {
    setAttachmentError(null);
    if (!fileList || fileList.length === 0) return;

    const incoming = Array.from(fileList);
    const remainingSlots = MAX_FEEDBACK_ATTACHMENTS - attachments.length;
    if (remainingSlots <= 0) {
      setAttachmentError(`الحد الأقصى ${MAX_FEEDBACK_ATTACHMENTS} صور لكل بلاغ.`);
      return;
    }

    const rejected: string[] = [];
    const accepted: LocalAttachment[] = [];

    for (const file of incoming) {
      if (accepted.length >= remainingSlots) {
        rejected.push(`${file.name}: تم تجاوز حد ${MAX_FEEDBACK_ATTACHMENTS} صور`);
        continue;
      }

      const lowerName = file.name.toLowerCase();
      if (file.type === "image/svg+xml" || lowerName.endsWith(".svg")) {
        rejected.push(`${file.name}: ملفات SVG غير مسموحة لأسباب أمنية`);
        continue;
      }

      if (!ALLOWED_FEEDBACK_IMAGE_MIMES.includes(file.type)) {
        rejected.push(`${file.name}: الصيغة غير مدعومة (PNG، JPEG، WebP فقط)`);
        continue;
      }

      if (file.size > MAX_FEEDBACK_ATTACHMENT_BYTES) {
        rejected.push(`${file.name}: الحجم يتجاوز 5 ميجابايت`);
        continue;
      }

      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setAttachments((prev) => [...prev, ...accepted]);
    }
    if (rejected.length > 0) {
      setAttachmentError(rejected.join(" • "));
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
    setAttachmentError(null);
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setType("bug");
    setImpactArea("pos");
    setSeverity("major");
    setAttachmentError(null);
    setAttachments((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (!trimmedTitle || !trimmedDesc) {
      setBanner({
        kind: "error",
        message: "يرجى إدخال عنوان واضح ووصف تفصيلي للبلاغ.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitMerchantFeedback({
        type,
        title: trimmedTitle,
        description: trimmedDesc,
        impact_area: impactArea,
        severity: type === "bug" ? severity : null,
        context_json:
          type === "bug" && includeContext ? buildSanitizedClientContext() : null,
        attachments: attachments.map((item) => item.file),
      });

      resetForm();
      setBanner({
        kind: "success",
        message: `تم إرسال البلاغ بنجاح برقم #${created.id}. سيبقى خاصاً بمتجرك حتى يراجع فريق المنصة.`,
      });
      setItems((prev) => [created, ...prev]);
      setActiveTab("mine");
    } catch (err) {
      setBanner({
        kind: "error",
        message: err instanceof Error ? err.message : "تعذر إرسال البلاغ، حاول مرة أخرى.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (item: MerchantFeedbackItem) => {
    setVotingId(item.id);
    try {
      const res = await toggleFeedbackVote(item.id);
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                has_voted: res.voted,
                votes_count: res.votes_count,
                unique_tenants_count: res.unique_tenants_count,
                priority_score: res.priority_score,
              }
            : row,
        ),
      );
      if (selectedDetail && selectedDetail.id === item.id) {
        setSelectedDetail({
          ...selectedDetail,
          has_voted: res.voted,
          votes_count: res.votes_count,
          unique_tenants_count: res.unique_tenants_count,
          priority_score: res.priority_score,
        });
      }
    } catch (err) {
      setBanner({
        kind: "error",
        message: err instanceof Error ? err.message : "تعذر تسجيل التصويت.",
      });
    } finally {
      setVotingId(null);
    }
  };

  const contextEntries = useMemo(() => {
    return Object.entries(clientContext).filter(
      ([, v]) => typeof v === "string" && v.trim().length > 0,
    );
  }, [clientContext]);

  return (
    <TooltipProvider delayDuration={180}>
      <div
        dir="rtl"
        className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6"
      >
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)] sm:text-3xl">
              البلاغات والاقتراحات
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
              أرسل بلاغات الأعطال أو مقترحات التطوير مباشرة إلى فريق مقترن. جميع
              البلاغات الجديدة تكون خاصة بمتجرك افتراضياً.
            </p>
          </div>
          <Link
            href="/feedback"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-[8px] border border-[var(--mq-pine)]/25 bg-white px-4 text-sm font-semibold text-[var(--mq-pine)] transition-colors hover:bg-[var(--mq-pine)]/5 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px] sm:self-auto dark:border-[var(--mq-emerald)]/30 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-emerald)] dark:hover:bg-[var(--mq-elevated)]"
          >
            <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>خارطة الطريق العامة</span>
          </Link>
        </header>

        {/* Feedback Banner */}
        {banner && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-[8px] border p-4 text-sm font-medium ${
              banner.kind === "success"
                ? "border-[var(--mq-emerald)]/40 bg-[var(--mq-emerald)]/10 text-[var(--mq-pine)] dark:border-[var(--mq-emerald)]/35 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-canvas)]"
                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.kind === "success" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} />
              )}
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[6px] opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)]"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Primary Tabs */}
        <FeedbackTabs<PageTab>
          ariaLabel="أقسام البلاغات والاقتراحات"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              value: "new",
              label: "إرسال جديد",
              icon: <MessageSquarePlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
            },
            {
              value: "mine",
              label: "بلاغاتي",
              count: items.length > 0 ? items.length : undefined,
              icon: <ListChecks className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
            },
          ]}
        />

        {/* Tab Panel: New Submission */}
        {activeTab === "new" ? (
          <section
            role="tabpanel"
            id="feedback-panel-new"
            aria-labelledby="feedback-tab-new"
            className="rounded-[8px] border border-slate-200 bg-white p-5 sm:p-6 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]"
          >
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Type Radio Cards */}
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  نوع البلاغ
                </legend>
                <div
                  role="radiogroup"
                  aria-label="نوع البلاغ"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                >
                  {TYPE_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const selected = type === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-[8px] border p-3.5 transition-colors duration-150 focus-within:outline-2 focus-within:outline-[var(--mq-emerald)] focus-within:outline-offset-[2px] ${
                          selected
                            ? "border-[var(--mq-pine)] bg-[var(--mq-pine)]/5 dark:border-[var(--mq-emerald)] dark:bg-[var(--mq-elevated)]"
                            : "border-slate-200 bg-[var(--mq-canvas)] hover:border-slate-300 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:hover:border-[var(--mq-steel)]/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name="feedback_type"
                          value={option.value}
                          checked={selected}
                          onChange={() => setType(option.value)}
                          className="sr-only"
                        />
                        <span
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] ${
                            selected
                              ? "bg-[var(--mq-pine)] text-white dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)]"
                              : "bg-white text-[var(--mq-text-muted)] dark:bg-[var(--mq-surface)] dark:text-[var(--mq-steel)]"
                          }`}
                        >
                          <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
                        </span>
                        <span className="min-w-0 space-y-0.5">
                          <span className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {option.label}
                          </span>
                          <span className="block text-xs leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                            {option.hint}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Impact Area + Conditional Severity */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="feedback-impact-area"
                    className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                  >
                    القسم المتأثر
                  </label>
                  <select
                    id="feedback-impact-area"
                    value={impactArea}
                    onChange={(e) => setImpactArea(e.target.value as FeedbackImpactArea)}
                    className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-sm font-medium text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[2px] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                  >
                    {IMPACT_AREA_ENTRIES.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {type === "bug" ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="feedback-severity"
                      className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                    >
                      درجة الخطورة
                    </label>
                    <select
                      id="feedback-severity"
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
                      className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-sm font-medium text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[2px] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                    >
                      {SEVERITY_ENTRIES.map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              {/* Title with 160 char counter */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="feedback-title"
                    className="text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                  >
                    عنوان مختصر وواضح
                  </label>
                  <span
                    dir="ltr"
                    className={`font-inter text-xs tabular-nums ${
                      title.length >= 150
                        ? "font-semibold text-rose-700 dark:text-rose-300"
                        : "text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]"
                    }`}
                  >
                    {title.length}/160
                  </span>
                </div>
                <input
                  id="feedback-title"
                  type="text"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: تعليق طباعة الفاتورة عند اختيار الدفع المختلط"
                  className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3.5 text-sm text-[var(--mq-text)] placeholder:text-[var(--mq-text-muted)]/70 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[2px] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:placeholder:text-[var(--mq-muted)]"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label
                  htmlFor="feedback-description"
                  className="block text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                >
                  التفاصيل والخطوات
                </label>
                <textarea
                  id="feedback-description"
                  required
                  rows={5}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اشرح ما حدث أو الميزة المطلوبة، وخطوات إعادة المشكلة إن كان بلاغ عطل..."
                  className="w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] p-3.5 text-sm leading-relaxed text-[var(--mq-text)] placeholder:text-[var(--mq-text-muted)]/70 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[2px] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:placeholder:text-[var(--mq-muted)]"
                />
              </div>

              {/* Attachments (max 3, 5MB, no SVG) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    صور توضيحية (اختياري)
                  </span>
                  <span className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    حتى {MAX_FEEDBACK_ATTACHMENTS} صور · PNG / JPEG / WebP · بحد{" "}
                    <span dir="ltr" className="font-inter tabular-nums">
                      5MB
                    </span>{" "}
                    للصورة
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={(e) => handleFilesSelected(e.target.files)}
                    className="sr-only"
                    id="feedback-attachments-input"
                  />
                  <label
                    htmlFor="feedback-attachments-input"
                    className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[8px] border border-dashed border-[var(--mq-pine)]/40 bg-[var(--mq-canvas)] px-4 text-sm font-semibold text-[var(--mq-pine)] transition-colors hover:bg-[var(--mq-pine)]/5 focus-within:outline-2 focus-within:outline-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/40 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-emerald)] dark:hover:bg-[var(--mq-elevated)] ${
                      attachments.length >= MAX_FEEDBACK_ATTACHMENTS
                        ? "pointer-events-none opacity-50"
                        : ""
                    }`}
                  >
                    <Paperclip className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>إرفاق صورة</span>
                    <span dir="ltr" className="font-inter text-xs tabular-nums opacity-80">
                      ({attachments.length}/{MAX_FEEDBACK_ATTACHMENTS})
                    </span>
                  </label>
                  <span className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    تُحفظ المرفقات بشكل خاص ولا تظهر على خارطة الطريق العامة.
                  </span>
                </div>

                {attachmentError ? (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{attachmentError}</span>
                  </p>
                ) : null}

                {attachments.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="relative overflow-hidden rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)]"
                      >
                        <div className="aspect-video w-full overflow-hidden bg-slate-100 dark:bg-[var(--mq-obsidian)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={att.previewUrl}
                            alt={att.file.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAttachment(att.id)}
                          aria-label={`إزالة ${att.file.name}`}
                          className="absolute top-1.5 end-1.5 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full bg-[var(--mq-obsidian)]/80 text-white transition-colors hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)]"
                        >
                          <X className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <span className="truncate text-xs font-medium text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {att.file.name}
                          </span>
                          <span
                            dir="ltr"
                            className="shrink-0 font-inter text-[11px] text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
                          >
                            {formatBytes(att.file.size)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Optional Sanitized Technical Context (bug reports only, opt-out) */}
              {type === "bug" ? (
                <Collapsible
                  open={contextOpen}
                  onOpenChange={setContextOpen}
                  className="rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <label className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      <input
                        type="checkbox"
                        checked={includeContext}
                        onChange={(e) => setIncludeContext(e.target.checked)}
                        className="h-4 w-4 accent-[var(--mq-pine)] dark:accent-[var(--mq-emerald)]"
                      />
                      <ShieldCheck
                        className="h-4 w-4 shrink-0 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]"
                        strokeWidth={1.75}
                      />
                      <span>إرفاق سياق تقني مُنقّح تلقائياً (يساعد في تسريع الحل)</span>
                    </label>

                    <CollapsibleTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-semibold text-[var(--mq-pine)] transition-colors hover:bg-[var(--mq-pine)]/10 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-emerald)] dark:hover:bg-[var(--mq-elevated)]"
                      >
                        <span>{contextOpen ? "إخفاء البيانات" : "معاينة البيانات"}</span>
                        {contextOpen ? (
                          <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                        )}
                      </button>
                    </CollapsibleTrigger>
                  </div>
                  <CollapsibleContent className="border-t border-slate-200 px-4 py-3 dark:border-[var(--mq-steel)]/15">
                    <p className="mb-2 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                      لا نرسل أي استعلامات رابط أو رموز دخول أو بيانات عملاء؛ فقط المعلومات
                      الأساسية التالية:
                    </p>
                    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {contextEntries.map(([key, value]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 rounded-[6px] bg-white px-3 py-1.5 text-xs dark:bg-[var(--mq-surface)]"
                        >
                          <dt className="font-inter font-medium text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]" dir="ltr">
                            {key}
                          </dt>
                          <dd className="truncate font-inter font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]" dir="ltr">
                            {String(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </CollapsibleContent>
                </Collapsible>
              ) : null}

              {/* Privacy note + Submit */}
              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-[var(--mq-steel)]/15">
                <p className="flex items-center gap-1.5 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                  <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>يصل بلاغك خاصاً لفريق المنصة ولا يُنشر للعامة إلا بقرار مراجعة بشري.</span>
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[8px] bg-[var(--mq-emerald)] px-6 text-sm font-bold text-[var(--mq-obsidian)] transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px] disabled:opacity-60 sm:min-h-[44px] cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Send className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>{submitting ? "جاري الإرسال..." : "إرسال البلاغ"}</span>
                </button>
              </div>
            </form>
          </section>
        ) : (
          /* Tab Panel: My Feedbacks */
          <section
            role="tabpanel"
            id="feedback-panel-mine"
            aria-labelledby="feedback-tab-mine"
            className="space-y-4"
          >
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-white p-3.5 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="تصفية حسب النوع"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                >
                  <option value="all">كل الأنواع</option>
                  {TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="تصفية حسب الحالة"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                >
                  <option value="all">كل الحالات</option>
                  {STATUS_ENTRIES.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void loadList()}
                disabled={loadingList}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3.5 text-xs font-semibold text-[var(--mq-text)] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:hover:bg-[var(--mq-elevated)] cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`}
                  strokeWidth={1.75}
                />
                <span>تحديث</span>
              </button>
            </div>

            {listError ? (
              <div role="alert" className="rounded-[8px] border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                {listError}
              </div>
            ) : null}

            {loadingList && items.length === 0 ? (
              <div className="flex min-h-[180px] items-center justify-center rounded-[8px] border border-slate-200 bg-white dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <Loader2
                  className="h-6 w-6 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]"
                  strokeWidth={1.75}
                />
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-[8px] border border-slate-200 bg-white px-6 py-12 text-center dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <MessageSquarePlus
                  className="h-8 w-8 text-[var(--mq-muted)] dark:text-[var(--mq-steel)]"
                  strokeWidth={1.75}
                />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    لا توجد بلاغات مطابقة حالياً
                  </h2>
                  <p className="text-sm text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    يمكنك إرسال أول بلاغ عطل أو مقترح تطوير الآن.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("new")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--mq-pine)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)] cursor-pointer"
                >
                  <span>إرسال بلاغ جديد</span>
                  <ArrowRight className="h-4 w-4 rotate-180" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col gap-4 rounded-[8px] border border-slate-200 bg-white p-4 transition-colors duration-150 hover:border-[var(--mq-pine)]/35 sm:flex-row sm:items-start sm:justify-between dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)] dark:hover:border-[var(--mq-emerald)]/35"
                  >
                    <button
                      type="button"
                      onClick={() => void openDetail(item)}
                      className="min-w-0 flex-1 space-y-2 text-start focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[4px] rounded-[6px] cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="font-inter text-xs font-semibold text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
                        >
                          #{item.id}
                        </span>
                        <FeedbackTypeBadge type={item.type} />
                        <FeedbackSeverityBadge severity={item.severity} />
                        <FeedbackStatusBadge status={item.status} />
                        <FeedbackImpactAreaBadge impactArea={item.impact_area} />
                        <FeedbackVisibilityBadge visibility={item.visibility} />
                      </div>
                      <h2 className="text-base font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        {item.title}
                      </h2>
                      <p className="line-clamp-2 text-sm leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        {item.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        <span>{formatFeedbackDate(item.created_at)}</span>
                        {item.attachments && item.attachments.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {item.attachments.length}
                            </span>
                            <span>مرفق</span>
                          </span>
                        ) : null}
                        {item.public_updates && item.public_updates.length > 0 ? (
                          <span className="font-semibold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]">
                            {item.public_updates.length} تحديث عام
                          </span>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                      <button
                        type="button"
                        onClick={() => void handleVote(item)}
                        disabled={votingId === item.id}
                        aria-pressed={Boolean(item.has_voted)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 cursor-pointer ${
                          item.has_voted
                            ? "border-[var(--mq-emerald)] bg-[var(--mq-emerald)] text-[var(--mq-obsidian)]"
                            : "border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] hover:border-[var(--mq-pine)]/40 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                        <span dir="ltr" className="font-inter tabular-nums">
                          {item.votes_count ?? 0}
                        </span>
                      </button>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            tabIndex={0}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-slate-200 bg-[var(--mq-canvas)] px-2.5 text-xs font-medium text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]"
                          >
                            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {item.unique_tenants_count ?? 0}
                            </span>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          عدد المتاجر الفريدة المؤيدة لهذا البلاغ
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Detail Drawer (Radix Sheet) */}
        <Sheet
          open={selectedId !== null}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedId(null);
              setSelectedDetail(null);
            }
          }}
        >
          <SheetContent
            side="left"
            hideCloseButton
            className="flex h-full w-full flex-col overflow-y-auto border-e border-slate-200 bg-[var(--mq-canvas)] p-0 sm:max-w-xl dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-obsidian)]"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
              <SheetHeader className="min-w-0 flex-1 space-y-1.5 text-start sm:text-start">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedDetail ? (
                    <>
                      <span
                        dir="ltr"
                        className="font-inter text-xs font-bold text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
                      >
                        #{selectedDetail.id}
                      </span>
                      <FeedbackTypeBadge type={selectedDetail.type} />
                      <FeedbackStatusBadge status={selectedDetail.status} />
                      <FeedbackVisibilityBadge visibility={selectedDetail.visibility} />
                    </>
                  ) : null}
                </div>
                <SheetTitle className="text-lg font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  {selectedDetail?.title || "تفاصيل البلاغ"}
                </SheetTitle>
                <SheetDescription className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                  {selectedDetail
                    ? `أُرسل في ${formatFeedbackDate(selectedDetail.created_at)} · مؤشر الأولوية ${formatPriorityScore(selectedDetail.priority_score)}`
                    : ""}
                </SheetDescription>
              </SheetHeader>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setSelectedDetail(null);
                }}
                aria-label="إغلاق التفاصيل"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:hover:bg-[var(--mq-elevated)] cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {selectedDetail ? (
              <div className="flex-1 space-y-5 p-5">
                {detailError ? (
                  <div role="alert" className="rounded-[8px] border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                    {detailError}
                  </div>
                ) : null}

                {/* Description */}
                <div className="space-y-2 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      الوصف
                    </h3>
                    <div className="flex items-center gap-2">
                      <FeedbackImpactAreaBadge impactArea={selectedDetail.impact_area} />
                      <FeedbackSeverityBadge severity={selectedDetail.severity} />
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    {selectedDetail.description}
                  </p>
                </div>

                {/* Public Resolution Note */}
                {selectedDetail.public_resolution_note ? (
                  <div className="space-y-1.5 rounded-[8px] border border-[var(--mq-emerald)]/40 bg-[var(--mq-emerald)]/10 p-4 dark:border-[var(--mq-emerald)]/35 dark:bg-[var(--mq-emerald)]/15">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                      <span>ملخص القرار / الحل</span>
                    </h3>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      {selectedDetail.public_resolution_note}
                    </p>
                  </div>
                ) : null}

                {/* Public Updates Timeline ONLY */}
                <div className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      <Globe className="h-4 w-4 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                      <span>ردود فريق المنصة</span>
                    </h3>
                    {loadingDetail ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" />
                    ) : null}
                  </div>
                  {selectedDetail.public_updates &&
                  selectedDetail.public_updates.length > 0 ? (
                    <ol className="space-y-3">
                      {selectedDetail.public_updates.map((upd) => (
                        <li
                          key={upd.id}
                          className="rounded-[8px] border border-[var(--mq-pine)]/20 bg-[var(--mq-canvas)] p-3 dark:border-[var(--mq-emerald)]/25 dark:bg-[var(--mq-graphite)]"
                        >
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                            <span className="font-semibold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]">
                              {FEEDBACK_AUTHOR_TYPE_LABELS[upd.author_type] ?? upd.author_type}
                            </span>
                            <span>{formatFeedbackDate(upd.created_at)}</span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {upd.body}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                      لم تُضف ردود عامة بعد. سيتم إشعارك فور وجود تحديث.
                    </p>
                  )}
                </div>

                {/* Private Attachments */}
                <div className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    <Paperclip className="h-4 w-4 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                    <span>المرفقات الخاصة</span>
                  </h3>
                  <PrivateAttachmentGallery
                    feedbackId={selectedDetail.id}
                    attachments={selectedDetail.attachments ?? []}
                  />
                </div>

                {/* Sanitized Context */}
                {selectedDetail.context_json &&
                Object.keys(selectedDetail.context_json).length > 0 ? (
                  <div className="space-y-2 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                    <h3 className="text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      السياق التقني المُنقّح
                    </h3>
                    <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {Object.entries(selectedDetail.context_json).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between gap-2 rounded-[6px] bg-[var(--mq-canvas)] px-2.5 py-1.5 text-xs dark:bg-[var(--mq-graphite)]"
                        >
                          <dt dir="ltr" className="font-inter text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                            {k}
                          </dt>
                          <dd dir="ltr" className="truncate font-inter font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {String(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}
              </div>
            ) : null}
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}
