"use client";

import { useCallback, useEffect, useState } from "react";
import {
  MessageSquare,
  RefreshCw,
  Search,
  Building2,
  ThumbsUp,
  X,
  Lock,
  Globe,
  Webhook,
  Send,
  ShieldAlert,
  Save,
  Trash2,
  Paperclip,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Link2,
  RotateCcw,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  superAdminApi,
  type CustomerFeedbackRecord,
  type FeedbackEffort,
  type FeedbackImpactArea,
  type FeedbackPriority,
  type FeedbackSeverity,
  type FeedbackStatus,
  type FeedbackType,
  type FeedbackUpdateVisibility,
  type FeedbackVisibility,
  type FeedbackWebhookStatus,
  type SuperAdminFeedbackListResponse,
} from "@/lib/super-admin-api";
import {
  FEEDBACK_AUTHOR_TYPE_LABELS,
  FEEDBACK_EFFORT_LABELS,
  FEEDBACK_IMPACT_AREA_LABELS,
  FEEDBACK_PRIORITY_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_STATUS_LABELS,
  FEEDBACK_TYPE_LABELS,
  FEEDBACK_WEBHOOK_STATUS_LABELS,
} from "@/lib/feedback-api";
import {
  FeedbackImpactAreaBadge,
  FeedbackPriorityBadge,
  FeedbackSeverityBadge,
  FeedbackStatusBadge,
  FeedbackTypeBadge,
  FeedbackVisibilityBadge,
  FeedbackWebhookStatusBadge,
  formatFeedbackDate,
  formatPriorityScore,
} from "@/components/feedback/FeedbackBadges";
import { PrivateAttachmentGallery } from "@/components/feedback/PrivateAttachmentGallery";

type SortKey = "priority_score" | "tenants" | "votes" | "newest";
type WebhookEventType = "feedback.escalated" | "feedback.reopened" | "feedback.created";

const TYPE_ENTRIES = Object.entries(FEEDBACK_TYPE_LABELS) as Array<[FeedbackType, string]>;
const STATUS_ENTRIES = Object.entries(FEEDBACK_STATUS_LABELS) as Array<[FeedbackStatus, string]>;
const PRIORITY_ENTRIES = Object.entries(FEEDBACK_PRIORITY_LABELS) as Array<
  [FeedbackPriority, string]
>;
const SEVERITY_ENTRIES = Object.entries(FEEDBACK_SEVERITY_LABELS) as Array<
  [FeedbackSeverity, string]
>;
const IMPACT_ENTRIES = Object.entries(FEEDBACK_IMPACT_AREA_LABELS) as Array<
  [FeedbackImpactArea, string]
>;
const EFFORT_ENTRIES = Object.entries(FEEDBACK_EFFORT_LABELS) as Array<[FeedbackEffort, string]>;
const WEBHOOK_STATUS_ENTRIES = Object.entries(FEEDBACK_WEBHOOK_STATUS_LABELS) as Array<
  [FeedbackWebhookStatus, string]
>;

export default function SuperAdminFeedbacksPage() {
  // List & filters
  const [items, setItems] = useState<CustomerFeedbackRecord[]>([]);
  const [meta, setMeta] = useState<SuperAdminFeedbackListResponse["meta"] | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [impactFilter, setImpactFilter] = useState<string>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<string>("all");
  const [webhookFilter, setWebhookFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("priority_score");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const requestKey = `${typeFilter}|${statusFilter}|${priorityFilter}|${severityFilter}|${impactFilter}|${visibilityFilter}|${webhookFilter}|${debouncedQuery}|${sort}|${page}|${refreshTick}`;
  const loading = loadedKey !== requestKey;

  // Toast banner
  const [toast, setToast] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<CustomerFeedbackRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Section 1: Classification & Control form
  const [editStatus, setEditStatus] = useState<FeedbackStatus>("pending");
  const [editPriority, setEditPriority] = useState<FeedbackPriority>("medium");
  const [editEffort, setEditEffort] = useState<string>("");
  const [editSeverity, setEditSeverity] = useState<string>("");
  const [editVisibility, setEditVisibility] = useState<FeedbackVisibility>("private");
  const [confirmMakePublic, setConfirmMakePublic] = useState(false);
  const [editDuplicateOfId, setEditDuplicateOfId] = useState<string>("");
  const [editResolutionNote, setEditResolutionNote] = useState<string>("");
  const [editExternalRef, setEditExternalRef] = useState<string>("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Section 2: Updates timeline form (defaults to internal_note!)
  const [updateVisibility, setUpdateVisibility] =
    useState<FeedbackUpdateVisibility>("internal_note");
  const [updateBody, setUpdateBody] = useState("");
  const [sendingUpdate, setSendingUpdate] = useState(false);

  // Section 3: Orca Webhook resend
  const [resendEventType, setResendEventType] =
    useState<WebhookEventType>("feedback.escalated");
  const [resendingWebhook, setResendingWebhook] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim().slice(0, 100));
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const hydrateDrawerForm = useCallback((record: CustomerFeedbackRecord) => {
    setEditStatus(record.status);
    setEditPriority(record.priority ?? "medium");
    setEditEffort(record.effort ?? "");
    setEditSeverity(record.severity ?? "");
    setEditVisibility(record.visibility ?? "private");
    setConfirmMakePublic(false);
    setEditDuplicateOfId(record.duplicate_of_id ? String(record.duplicate_of_id) : "");
    setEditResolutionNote(record.public_resolution_note ?? "");
    setEditExternalRef(record.external_ref ?? "");
    setConfirmDelete(false);
    setUpdateVisibility("internal_note");
    setUpdateBody("");
  }, []);

  const loadFeedbacks = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    superAdminApi
      .listFeedbacks({
        type: typeFilter !== "all" ? (typeFilter as FeedbackType) : undefined,
        status: statusFilter !== "all" ? (statusFilter as FeedbackStatus) : undefined,
        priority: priorityFilter !== "all" ? (priorityFilter as FeedbackPriority) : undefined,
        severity: severityFilter !== "all" ? (severityFilter as FeedbackSeverity) : undefined,
        impact_area: impactFilter !== "all" ? (impactFilter as FeedbackImpactArea) : undefined,
        visibility:
          visibilityFilter !== "all" ? (visibilityFilter as FeedbackVisibility) : undefined,
        webhook_status:
          webhookFilter !== "all" ? (webhookFilter as FeedbackWebhookStatus) : undefined,
        q: debouncedQuery || undefined,
        sort,
        page,
        per_page: 25,
      })
      .then((res) => {
        if (cancelled) return;
        setItems(Array.isArray(res?.data) ? res.data : []);
        setMeta(res?.meta ?? null);
      })
      .catch((err) => {
        if (cancelled) return;
        setToast({
          kind: "error",
          message: err instanceof Error ? err.message : "فشل تحميل صندوق البلاغات.",
        });
      })
      .finally(() => {
        if (cancelled) return;
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [
    typeFilter,
    statusFilter,
    priorityFilter,
    severityFilter,
    impactFilter,
    visibilityFilter,
    webhookFilter,
    debouncedQuery,
    sort,
    page,
    requestKey,
  ]);

  const openDrawer = useCallback(
    async (row: CustomerFeedbackRecord) => {
      setSelected(row);
      hydrateDrawerForm(row);
      setDrawerOpen(true);
      setLoadingDetail(true);
      try {
        const fresh = await superAdminApi.getFeedback(row.id);
        setSelected(fresh);
        hydrateDrawerForm(fresh);
      } catch (err) {
        setToast({
          kind: "error",
          message: err instanceof Error ? err.message : "تعذر جلب تفاصيل البلاغ الكاملة.",
        });
      } finally {
        setLoadingDetail(false);
      }
    },
    [hydrateDrawerForm],
  );

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setTypeFilter("all");
    setStatusFilter("all");
    setPriorityFilter("all");
    setSeverityFilter("all");
    setImpactFilter("all");
    setVisibilityFilter("all");
    setWebhookFilter("all");
    setSort("priority_score");
    setPage(1);
  };

  const isTransitioningToPublic =
    selected !== null && selected.visibility !== "public" && editVisibility === "public";

  const handleSaveClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    if (editStatus === "duplicate" && !editDuplicateOfId.trim()) {
      setToast({
        kind: "error",
        message: "يرجى إدخال رقم البلاغ الأصلي (duplicate_of_id) عند تعيين الحالة كمكرر.",
      });
      return;
    }

    if (isTransitioningToPublic && !confirmMakePublic) {
      setToast({
        kind: "error",
        message: "يرجى تأكيد الموافقة على نشر هذا البلاغ للعامة قبل الحفظ.",
      });
      return;
    }

    setSavingMeta(true);
    setToast(null);
    try {
      const updated = await superAdminApi.updateFeedback(selected.id, {
        status: editStatus,
        priority: editPriority,
        effort: editEffort ? (editEffort as FeedbackEffort) : null,
        severity: selected.type === "bug" ? (editSeverity ? (editSeverity as FeedbackSeverity) : null) : null,
        visibility: editVisibility,
        duplicate_of_id: editDuplicateOfId.trim() ? Number(editDuplicateOfId.trim()) : null,
        public_resolution_note: editResolutionNote.trim() || null,
        external_ref: editExternalRef.trim() || null,
      });
      setSelected(updated);
      hydrateDrawerForm(updated);
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setToast({ kind: "success", message: `تم تحديث تصنيف البلاغ #${updated.id}.` });
    } catch (err) {
      setToast({
        kind: "error",
        message: err instanceof Error ? err.message : "تعذر حفظ تغييرات التصنيف.",
      });
    } finally {
      setSavingMeta(false);
    }
  };

  const handleCreateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !updateBody.trim()) return;

    setSendingUpdate(true);
    setToast(null);
    try {
      const created = await superAdminApi.createFeedbackUpdate(selected.id, {
        body: updateBody.trim(),
        visibility: updateVisibility,
      });
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              all_updates: [...(prev.all_updates ?? []), created],
              all_updates_count: (prev.all_updates_count ?? prev.all_updates?.length ?? 0) + 1,
            }
          : prev,
      );
      setUpdateBody("");
      setToast({
        kind: "success",
        message:
          updateVisibility === "public"
            ? "تم إرسال الرد العام وإشعار التاجر بنجاح."
            : "تم حفظ الملاحظة الداخلية بنجاح.",
      });
    } catch (err) {
      setToast({
        kind: "error",
        message: err instanceof Error ? err.message : "تعذر حفظ التحديث.",
      });
    } finally {
      setSendingUpdate(false);
    }
  };

  const handleResendWebhook = async () => {
    if (!selected) return;
    setResendingWebhook(true);
    setToast(null);
    try {
      const res = await superAdminApi.resendFeedbackWebhook(selected.id, resendEventType);
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              webhook_status: res.webhook_status,
              webhook_attempts: res.webhook_attempts,
            }
          : prev,
      );
      setItems((prev) =>
        prev.map((row) =>
          row.id === selected.id
            ? {
                ...row,
                webhook_status: res.webhook_status,
                webhook_attempts: res.webhook_attempts,
              }
            : row,
        ),
      );
      setToast({
        kind: "success",
        message:
          res.webhook_status === "skipped"
            ? "رابط Orca غير مضبوط حالياً — تم تسجيل الحالة كـ skipped."
            : `تمت جدولة إعادة إرسال الحدث (${resendEventType}) إلى Orca.`,
      });
    } catch (err) {
      setToast({
        kind: "error",
        message: err instanceof Error ? err.message : "فشلت إعادة إرسال الويب هوك.",
      });
    } finally {
      setResendingWebhook(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    setDeleting(true);
    try {
      await superAdminApi.deleteFeedback(selected.id);
      const removedId = selected.id;
      setItems((prev) => prev.filter((row) => row.id !== removedId));
      setDrawerOpen(false);
      setSelected(null);
      setToast({ kind: "success", message: `تم حذف البلاغ #${removedId}.` });
    } catch (err) {
      setToast({
        kind: "error",
        message: err instanceof Error ? err.message : "تعذر حذف البلاغ.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    Boolean(debouncedQuery) ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    severityFilter !== "all" ||
    impactFilter !== "all" ||
    visibilityFilter !== "all" ||
    webhookFilter !== "all" ||
    sort !== "priority_score";

  return (
    <div dir="rtl" className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)] sm:text-3xl">
            <MessageSquare
              className="h-7 w-7 shrink-0 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]"
              strokeWidth={1.75}
            />
            <span>إدارة بلاغات المنتج والفرز</span>
          </h1>
          <p className="text-sm text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
            مراجعة بلاغات التجار، التحكم في الأولوية والرؤية العامة، الملاحظات الداخلية،
            وحالة جسر Orca.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadFeedbacks()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-semibold text-[var(--mq-text)] transition-colors hover:bg-[var(--mq-canvas)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 sm:self-auto dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)] dark:hover:bg-[var(--mq-elevated)] cursor-pointer"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            strokeWidth={1.75}
          />
          <span>تحديث الصندوق</span>
        </button>
      </header>

      {/* Toast */}
      {toast ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-[8px] border p-4 text-sm font-medium ${
            toast.kind === "success"
              ? "border-[var(--mq-emerald)]/40 bg-[var(--mq-emerald)]/10 text-[var(--mq-pine)] dark:border-[var(--mq-emerald)]/35 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-canvas)]"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="إغلاق التنبيه"
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[6px] opacity-80 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      ) : null}

      {/* Unified Filters */}
      <section className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              maxLength={100}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="بحث في العنوان أو الوصف..."
              aria-label="بحث في البلاغات"
              className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] ps-9 pe-3 text-sm text-[var(--mq-text)] placeholder:text-[var(--mq-text-muted)]/70 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
            />
          </div>

          <select
            aria-label="تصفية النوع"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">النوع: الكل</option>
            {TYPE_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية الحالة"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">الحالة: الكل</option>
            {STATUS_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية الأولوية"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">الأولوية: الكل</option>
            {PRIORITY_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية الخطورة"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">الخطورة: الكل</option>
            {SEVERITY_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية القسم المتأثر"
            value={impactFilter}
            onChange={(e) => {
              setImpactFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">القسم: الكل</option>
            {IMPACT_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية الرؤية"
            value={visibilityFilter}
            onChange={(e) => {
              setVisibilityFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">الرؤية: الكل</option>
            <option value="private">خاص</option>
            <option value="public">عام</option>
          </select>

          <select
            aria-label="تصفية حالة الويب هوك"
            value={webhookFilter}
            onChange={(e) => {
              setWebhookFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="all">الويب هوك: الكل</option>
            {WEBHOOK_STATUS_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="الترتيب"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortKey);
              setPage(1);
            }}
            className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
          >
            <option value="priority_score">الترتيب: مؤشر الأولوية</option>
            <option value="tenants">الترتيب: المتاجر الفريدة</option>
            <option value="votes">الترتيب: الأصوات</option>
            <option value="newest">الترتيب: الأحدث</option>
          </select>

          <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-2">
            <span className="text-xs font-semibold text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
              إجمالي النتائج:{" "}
              <span dir="ltr" className="font-inter font-bold text-[var(--mq-text)] tabular-nums dark:text-[var(--mq-canvas)]">
                {meta?.total ?? items.length}
              </span>
            </span>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-semibold text-[var(--mq-pine)] hover:bg-[var(--mq-pine)]/10 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-emerald)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>مسح الفلاتر</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Table */}
      <div className="overflow-hidden rounded-[8px] border border-slate-200 bg-white dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-start text-sm">
            <thead className="border-b border-slate-200 bg-[var(--mq-canvas)] text-xs font-bold text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]">
              <tr>
                <th className="p-3.5 text-start">البلاغ / المتجر</th>
                <th className="p-3.5 text-start">النوع</th>
                <th className="p-3.5 text-start">العنوان والتفاصيل</th>
                <th className="p-3.5 text-start">الأولوية / التأثير</th>
                <th className="p-3.5 text-start">الحالة</th>
                <th className="p-3.5 text-start">جسر Orca</th>
                <th className="p-3.5 text-center">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--mq-steel)]/15">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-12 text-center text-sm text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]"
                  >
                    لا توجد بلاغات مطابقة للفلاتر الحالية.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-[var(--mq-canvas)]/70 dark:hover:bg-[var(--mq-elevated)]/60"
                  >
                    <td className="p-3.5 align-top">
                      <div
                        dir="ltr"
                        className="font-inter text-xs font-bold text-[var(--mq-pine)] tabular-nums dark:text-[var(--mq-emerald)]"
                      >
                        #{row.id}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]" strokeWidth={1.75} />
                        <span className="max-w-[140px] truncate">
                          {row.tenant?.name || `متجر #${row.tenant_id ?? "—"}`}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        {formatFeedbackDate(row.created_at)}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <FeedbackTypeBadge type={row.type} />
                        <FeedbackSeverityBadge severity={row.severity} />
                        <FeedbackImpactAreaBadge impactArea={row.impact_area} />
                      </div>
                    </td>

                    <td className="max-w-xs p-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                          {row.title}
                        </span>
                        <FeedbackVisibilityBadge visibility={row.visibility} />
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        {row.description}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        {row.duplicate_of_id ? (
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Link2 className="h-3 w-3" strokeWidth={1.75} />
                            مكرر لـ{" "}
                            <span dir="ltr" className="font-inter tabular-nums">
                              #{row.duplicate_of_id}
                            </span>
                          </span>
                        ) : null}
                        {(row.attachments_count ?? row.attachments?.length ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="h-3 w-3" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {row.attachments_count ?? row.attachments?.length}
                            </span>
                          </span>
                        ) : null}
                        {(row.all_updates_count ?? row.all_updates?.length ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {row.all_updates_count ?? row.all_updates?.length}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <span
                          dir="ltr"
                          className="inline-flex items-center rounded-full border border-[var(--mq-gold)]/60 bg-[var(--mq-gold)]/15 px-2.5 py-0.5 font-inter text-xs font-bold text-[var(--mq-text)] tabular-nums dark:border-[var(--mq-gold)]/35 dark:text-[var(--mq-gold)]"
                        >
                          {formatPriorityScore(row.priority_score)}
                        </span>
                        <FeedbackPriorityBadge priority={row.priority} />
                        <div className="flex items-center gap-2 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                          <span className="inline-flex items-center gap-1" title="المتاجر الفريدة">
                            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {row.unique_tenants_count ?? 0}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1" title="الأصوات">
                            <ThumbsUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span dir="ltr" className="font-inter tabular-nums">
                              {row.votes_count ?? 0}
                            </span>
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <FeedbackStatusBadge status={row.status} />
                    </td>

                    <td className="p-3.5 align-top">
                      <FeedbackWebhookStatusBadge
                        status={row.webhook_status}
                        attempts={row.webhook_attempts}
                      />
                    </td>

                    <td className="p-3.5 text-center align-top">
                      <button
                        type="button"
                        onClick={() => void openDrawer(row)}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] border border-[var(--mq-pine)]/25 bg-[var(--mq-pine)]/10 px-3.5 text-xs font-bold text-[var(--mq-pine)] transition-colors hover:bg-[var(--mq-pine)] hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/30 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-emerald)] dark:hover:bg-[var(--mq-emerald)] dark:hover:text-[var(--mq-obsidian)] cursor-pointer"
                      >
                        فرز وإدارة
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {meta && meta.last_page > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-semibold text-[var(--mq-text)] hover:bg-slate-50 disabled:opacity-50 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)] cursor-pointer"
          >
            السابق
          </button>
          <span
            dir="ltr"
            className="font-inter text-xs font-semibold text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
          >
            {meta.current_page} / {meta.last_page}
          </span>
          <button
            type="button"
            disabled={page >= meta.last_page}
            onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-semibold text-[var(--mq-text)] hover:bg-slate-50 disabled:opacity-50 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)] cursor-pointer"
          >
            التالي
          </button>
        </div>
      ) : null}

      {/* Side Drawer (3 sections) */}
      <Sheet
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) {
            setConfirmDelete(false);
            setConfirmMakePublic(false);
          }
        }}
      >
        <SheetContent
          side="left"
          hideCloseButton
          className="flex h-full w-full flex-col overflow-y-auto border-e border-slate-200 bg-[var(--mq-canvas)] p-0 sm:max-w-2xl dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-obsidian)]"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
            <SheetHeader className="min-w-0 flex-1 space-y-1.5 text-start sm:text-start">
              {selected ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    dir="ltr"
                    className="font-inter text-xs font-bold text-[var(--mq-pine)] tabular-nums dark:text-[var(--mq-emerald)]"
                  >
                    #{selected.id}
                  </span>
                  <FeedbackTypeBadge type={selected.type} />
                  <FeedbackStatusBadge status={selected.status} />
                  <FeedbackVisibilityBadge visibility={selected.visibility} />
                  {loadingDetail ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" />
                  ) : null}
                </div>
              ) : null}
              <SheetTitle className="text-lg font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                {selected?.title || "تفاصيل البلاغ"}
              </SheetTitle>
              <SheetDescription className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                {selected
                  ? `${selected.tenant?.name || `متجر #${selected.tenant_id ?? "—"}`} · ${
                      selected.user?.name || "مستخدم"
                    } · ${formatFeedbackDate(selected.created_at)}`
                  : ""}
              </SheetDescription>
            </SheetHeader>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="إغلاق لوحة الفرز"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] cursor-pointer"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          {selected ? (
            <div className="flex-1 space-y-6 p-5">
              {/* Original Description */}
              <div className="rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  {selected.description}
                </p>
              </div>

              {/* Section 1: Classification & Control */}
              <section className="space-y-4 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-[var(--mq-steel)]/15">
                  <h2 className="text-sm font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    1. التصنيف والتحكم
                  </h2>
                  <span
                    dir="ltr"
                    className="rounded-full border border-[var(--mq-gold)]/60 bg-[var(--mq-gold)]/15 px-2.5 py-0.5 font-inter text-xs font-bold text-[var(--mq-text)] tabular-nums dark:border-[var(--mq-gold)]/35 dark:text-[var(--mq-gold)]"
                  >
                    Score {formatPriorityScore(selected.priority_score)}
                  </span>
                </div>

                <form onSubmit={handleSaveClassification} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor="sa-feedback-status" className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        الحالة
                      </label>
                      <select
                        id="sa-feedback-status"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as FeedbackStatus)}
                        className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                      >
                        {STATUS_ENTRIES.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="sa-feedback-priority" className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        الأولوية اليدوية
                      </label>
                      <select
                        id="sa-feedback-priority"
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as FeedbackPriority)}
                        className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                      >
                        {PRIORITY_ENTRIES.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="sa-feedback-effort" className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        الجهد المتوقع (Effort)
                      </label>
                      <select
                        id="sa-feedback-effort"
                        value={editEffort}
                        onChange={(e) => setEditEffort(e.target.value)}
                        className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                      >
                        <option value="">غير محدد (افتراضي M)</option>
                        {EFFORT_ENTRIES.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selected.type === "bug" ? (
                      <div className="space-y-1">
                        <label htmlFor="sa-feedback-severity" className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                          الخطورة (Severity)
                        </label>
                        <select
                          id="sa-feedback-severity"
                          value={editSeverity}
                          onChange={(e) => setEditSeverity(e.target.value)}
                          className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                        >
                          <option value="">غير محددة</option>
                          {SEVERITY_ENTRIES.map(([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div className="space-y-1">
                      <label htmlFor="sa-feedback-visibility" className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        نطاق الرؤية
                      </label>
                      <select
                        id="sa-feedback-visibility"
                        value={editVisibility}
                        onChange={(e) => {
                          const next = e.target.value as FeedbackVisibility;
                          setEditVisibility(next);
                          if (next !== "public") setConfirmMakePublic(false);
                        }}
                        className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                      >
                        <option value="private">خاص (للمتجر والإدارة فقط)</option>
                        <option value="public">عام (خارطة الطريق العامة)</option>
                      </select>
                    </div>

                    {editStatus === "duplicate" ? (
                      <div className="space-y-1">
                        <label
                          htmlFor="duplicate-of-id"
                          className="text-xs font-bold text-rose-700 dark:text-rose-300"
                        >
                          رقم البلاغ الأصلي (إلزامي)
                        </label>
                        <input
                          id="duplicate-of-id"
                          type="number"
                          min={1}
                          required
                          value={editDuplicateOfId}
                          onChange={(e) => setEditDuplicateOfId(e.target.value)}
                          placeholder="مثال: 42"
                          dir="ltr"
                          className="min-h-[44px] w-full rounded-[8px] border border-rose-300 bg-[var(--mq-canvas)] px-3 font-inter text-xs font-semibold text-[var(--mq-text)] tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-rose-700 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Security warning when toggling private -> public */}
                  {isTransitioningToPublic ? (
                    <div
                      role="alert"
                      className="space-y-2 rounded-[8px] border border-[var(--mq-gold)] bg-[var(--mq-gold)]/20 p-3.5 text-xs text-[var(--mq-text)] dark:border-[var(--mq-gold)]/50 dark:bg-[var(--mq-gold)]/10 dark:text-[var(--mq-canvas)]"
                    >
                      <div className="flex items-start gap-2 font-bold">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                        <span>تنبيه أمان قبل النشر للعامة</span>
                      </div>
                      <p className="leading-relaxed">
                        سيظهر العنوان ومقتطف الوصف وملخص الحل للجميع على صفحة{" "}
                        <span dir="ltr" className="font-inter font-semibold">
                          /feedback
                        </span>
                        . لن تُعرض أي مرفقات أو ملاحظات داخلية أو بيانات متجر أو سياق
                        تقني. تأكد من خلو العنوان والوصف من أسماء عملاء أو أسرار.
                      </p>
                      <label className="flex cursor-pointer items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={confirmMakePublic}
                          onChange={(e) => setConfirmMakePublic(e.target.checked)}
                          className="h-4 w-4 accent-[var(--mq-pine)] dark:accent-[var(--mq-emerald)]"
                        />
                        <span>راجعت النص وأوافق على جعله عاماً</span>
                      </label>
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    <label
                      htmlFor="public-resolution-note"
                      className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                    >
                      ملاحظة الحل / القرار العامة
                    </label>
                    <textarea
                      id="public-resolution-note"
                      rows={2}
                      maxLength={2000}
                      value={editResolutionNote}
                      onChange={(e) => setEditResolutionNote(e.target.value)}
                      placeholder="تظهر للتاجر وللزوار في حال كان البلاغ عاماً..."
                      className="w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] p-3 text-xs leading-relaxed text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="external-ref"
                      className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]"
                    >
                      مرجع خارجي (رابط HTTPS أو معرّف تذكرة)
                    </label>
                    <input
                      id="external-ref"
                      type="text"
                      maxLength={500}
                      dir="ltr"
                      value={editExternalRef}
                      onChange={(e) => setEditExternalRef(e.target.value)}
                      placeholder="https://github.com/... أو PR#123"
                      className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 font-inter text-xs text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-rose-800/60 dark:text-rose-300 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        <span>حذف البلاغ</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDelete()}
                          disabled={deleting}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                        >
                          {deleting ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 px-3 text-xs font-semibold dark:border-[var(--mq-steel)]/25 cursor-pointer"
                        >
                          تراجع
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingMeta}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--mq-pine)] px-5 text-xs font-bold text-white hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)] cursor-pointer"
                    >
                      {savingMeta ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" strokeWidth={1.75} />
                      )}
                      <span>{savingMeta ? "جاري الحفظ..." : "حفظ التصنيف"}</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Section 2: Updates Timeline (internal_note default!) */}
              <section className="space-y-4 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <h2 className="border-b border-slate-100 pb-2.5 text-sm font-extrabold text-[var(--mq-text)] dark:border-[var(--mq-steel)]/15 dark:text-[var(--mq-canvas)]">
                  2. سجل التحديثات والردود
                </h2>

                {selected.all_updates && selected.all_updates.length > 0 ? (
                  <ol className="space-y-2.5">
                    {selected.all_updates.map((upd) => {
                      const isInternal = upd.visibility !== "public";
                      return (
                        <li
                          key={upd.id}
                          className={`rounded-[8px] border p-3 text-xs ${
                            isInternal
                              ? "border-[var(--mq-gold)] bg-[var(--mq-gold)]/10 dark:border-[var(--mq-gold)]/45 dark:bg-[var(--mq-gold)]/10"
                              : "border-[var(--mq-pine)]/25 bg-[var(--mq-pine)]/5 dark:border-[var(--mq-emerald)]/30 dark:bg-[var(--mq-emerald)]/10"
                          }`}
                        >
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${
                                  isInternal
                                    ? "bg-[var(--mq-gold)]/30 text-[var(--mq-text)] dark:text-[var(--mq-gold)]"
                                    : "bg-[var(--mq-pine)]/15 text-[var(--mq-pine)] dark:bg-[var(--mq-emerald)]/20 dark:text-[var(--mq-emerald)]"
                                }`}
                              >
                                {isInternal ? (
                                  <Lock className="h-3 w-3" strokeWidth={1.75} />
                                ) : (
                                  <Globe className="h-3 w-3" strokeWidth={1.75} />
                                )}
                                <span>{isInternal ? "ملاحظة داخلية" : "رد عام"}</span>
                              </span>
                              <span className="font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                                {upd.author?.name ||
                                  FEEDBACK_AUTHOR_TYPE_LABELS[upd.author_type] ||
                                  upd.author_type}
                              </span>
                              {upd.status_from && upd.status_to ? (
                                <span
                                  dir="ltr"
                                  className="rounded-full bg-slate-200/70 px-2 py-0.5 font-inter text-[11px] font-medium text-[var(--mq-text)] dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]"
                                >
                                  {upd.status_from} → {upd.status_to}
                                </span>
                              ) : null}
                            </div>
                            <span className="text-[11px] text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                              {formatFeedbackDate(upd.created_at)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {upd.body}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    لا توجد تحديثات مسجلة بعد.
                  </p>
                )}

                <form
                  onSubmit={handleCreateUpdate}
                  className={`space-y-3 rounded-[8px] border-2 p-3.5 transition-colors ${
                    updateVisibility === "internal_note"
                      ? "border-[var(--mq-gold)] bg-[var(--mq-gold)]/5"
                      : "border-[var(--mq-pine)]/40 bg-[var(--mq-pine)]/5 dark:border-[var(--mq-emerald)]/40 dark:bg-[var(--mq-emerald)]/10"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUpdateVisibility("internal_note")}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] cursor-pointer ${
                        updateVisibility === "internal_note"
                          ? "border-[var(--mq-gold)] bg-[var(--mq-gold)] text-[var(--mq-obsidian)]"
                          : "border-slate-200 bg-white text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]"
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>ملاحظة داخلية (افتراضي)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUpdateVisibility("public")}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] cursor-pointer ${
                        updateVisibility === "public"
                          ? "border-[var(--mq-pine)] bg-[var(--mq-pine)] text-white dark:border-[var(--mq-emerald)] dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)]"
                          : "border-slate-200 bg-white text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]"
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>رد عام للتاجر</span>
                    </button>
                  </div>

                  <textarea
                    required
                    aria-label={
                      updateVisibility === "internal_note"
                        ? "نص الملاحظة الداخلية"
                        : "نص الرد العام للتاجر"
                    }
                    rows={3}
                    maxLength={5000}
                    value={updateBody}
                    onChange={(e) => setUpdateBody(e.target.value)}
                    placeholder={
                      updateVisibility === "internal_note"
                        ? "ملاحظة خاصة بالفريق الداخلي (لن يراها التاجر)..."
                        : "رد رسمي سيظهر للتاجر وسيُرسل له إشعار..."
                    }
                    className="w-full rounded-[8px] border border-slate-200 bg-white p-3 text-sm leading-relaxed text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingUpdate || !updateBody.trim()}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-[8px] px-5 text-xs font-bold transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 cursor-pointer ${
                        updateVisibility === "public"
                          ? "bg-[var(--mq-emerald)] text-[var(--mq-obsidian)]"
                          : "bg-[var(--mq-pine)] text-white dark:bg-[var(--mq-gold)] dark:text-[var(--mq-obsidian)]"
                      }`}
                    >
                      {sendingUpdate ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : updateVisibility === "public" ? (
                        <Send className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <Lock className="h-4 w-4" strokeWidth={1.75} />
                      )}
                      <span>
                        {updateVisibility === "public"
                          ? "إرسال رد وإشعار التاجر"
                          : "حفظ الملاحظة الداخلية"}
                      </span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Section 3: Orca Webhook Bridge & Private Attachments */}
              <section className="space-y-4 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-sm font-extrabold text-[var(--mq-text)] dark:border-[var(--mq-steel)]/15 dark:text-[var(--mq-canvas)]">
                  <Webhook className="h-4 w-4 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                  <span>3. جسر Orca والمرفقات الخاصة</span>
                </h2>

                <div className="space-y-3 rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] p-3.5 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <FeedbackWebhookStatusBadge
                      status={selected.webhook_status}
                      attempts={selected.webhook_attempts ?? 0}
                    />
                    <span className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                      آخر إرسال: {formatFeedbackDate(selected.webhook_last_sent_at)}
                    </span>
                  </div>

                  {selected.webhook_last_error ? (
                    <p
                      dir="ltr"
                      className="rounded-[6px] border border-rose-200 bg-rose-50 px-2.5 py-2 font-inter text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
                    >
                      {selected.webhook_last_error}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="نوع حدث إعادة الإرسال"
                      value={resendEventType}
                      onChange={(e) => setResendEventType(e.target.value as WebhookEventType)}
                      dir="ltr"
                      className="min-h-[44px] flex-1 rounded-[8px] border border-slate-200 bg-white px-3 font-inter text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)]"
                    >
                      <option value="feedback.escalated">feedback.escalated</option>
                      <option value="feedback.reopened">feedback.reopened</option>
                      <option value="feedback.created">feedback.created</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void handleResendWebhook()}
                      disabled={resendingWebhook}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[var(--mq-pine)] px-4 text-xs font-bold text-white hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)] cursor-pointer"
                    >
                      {resendingWebhook ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                      )}
                      <span>إعادة الإرسال</span>
                    </button>
                  </div>

                  {selected.webhook_events && selected.webhook_events.length > 0 ? (
                    <div className="space-y-1 border-t border-slate-200 pt-2.5 dark:border-[var(--mq-steel)]/15">
                      <p className="text-[11px] font-bold text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                        أحدث أحداث الويب هوك:
                      </p>
                      <ul className="space-y-1">
                        {selected.webhook_events.slice(0, 5).map((ev) => (
                          <li
                            key={ev.id}
                            dir="ltr"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-white px-2.5 py-1.5 font-inter text-[11px] text-[var(--mq-text)] dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)]"
                          >
                            <span className="truncate font-semibold">
                              {ev.direction} · {ev.event_id}
                            </span>
                            <span className="text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                              {ev.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                {/* Private Attachments with Lightbox */}
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    <Paperclip className="h-4 w-4 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                    <span>المرفقات الخاصة (اضغط للتكبير)</span>
                  </h3>
                  <PrivateAttachmentGallery
                    feedbackId={selected.id}
                    attachments={selected.attachments ?? []}
                  />
                </div>

                {/* Sanitized Context */}
                {selected.context_json && Object.keys(selected.context_json).length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      السياق التقني المُنقّح
                    </h3>
                    <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {Object.entries(selected.context_json).map(([k, v]) => (
                        <div
                          key={k}
                          dir="ltr"
                          className="flex items-center justify-between gap-2 rounded-[6px] bg-[var(--mq-canvas)] px-2.5 py-1.5 font-inter text-xs dark:bg-[var(--mq-graphite)]"
                        >
                          <dt className="text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                            {k}
                          </dt>
                          <dd className="truncate font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                            {String(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}
              </section>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
