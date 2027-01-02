"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Search,
  ThumbsUp,
  Building2,
  Map,
  Vote,
  Archive,
  MessageSquarePlus,
  Loader2,
  X,
  ArrowUpDown,
  LogIn,
  CheckCircle2,
  Globe,
  Link2,
} from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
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
import { getStoredToken } from "@/lib/api";
import {
  FEEDBACK_AUTHOR_TYPE_LABELS,
  FEEDBACK_IMPACT_AREA_LABELS,
  FEEDBACK_TYPE_LABELS,
  getPublicFeedback,
  listPublicFeedbacks,
  toggleFeedbackVote,
  type FeedbackImpactArea,
  type FeedbackType,
  type PublicFeedbackItem,
  type PublicFeedbackMeta,
} from "@/lib/feedback-api";
import {
  FeedbackImpactAreaBadge,
  FeedbackStatusBadge,
  FeedbackTypeBadge,
  formatFeedbackDate,
  formatPriorityScore,
} from "@/components/feedback/FeedbackBadges";
import { FeedbackTabs } from "@/components/feedback/FeedbackTabs";

type BoardTab = "voting" | "roadmap" | "archive";
type RoadmapStage = "planned" | "in_progress" | "shipped";
type SortMode = "impact" | "tenants" | "newest";

const ROADMAP_STAGES: Array<{ key: RoadmapStage; label: string; hint: string }> = [
  { key: "planned", label: "مخطط لها", hint: "معتمدة ضمن الخطة القادمة" },
  { key: "in_progress", label: "جاري التنفيذ", hint: "قيد التطوير حالياً" },
  { key: "shipped", label: "تم الإطلاق", hint: "متاحة الآن في المنظومة" },
];

const TYPE_ENTRIES = Object.entries(FEEDBACK_TYPE_LABELS) as Array<[FeedbackType, string]>;
const IMPACT_AREA_ENTRIES = Object.entries(FEEDBACK_IMPACT_AREA_LABELS) as Array<
  [FeedbackImpactArea, string]
>;

export default function PublicFeedbackBoardPage() {
  const [boardTab, setBoardTab] = useState<BoardTab>("voting");
  const [mobileStage, setMobileStage] = useState<RoadmapStage>("planned");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [impactFilter, setImpactFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortMode>("impact");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PublicFeedbackItem[]>([]);
  const [meta, setMeta] = useState<PublicFeedbackMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [votingId, setVotingId] = useState<number | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const hasSession = isClient ? Boolean(getStoredToken()) : false;

  // Quick sign-in dialog
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authDialogReason, setAuthDialogReason] = useState<"vote" | "submit">("vote");

  // Detail sheet
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<PublicFeedbackItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim().slice(0, 100));
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const statusQueryForTab = useMemo(() => {
    if (boardTab === "voting") return "triaged";
    if (boardTab === "roadmap") return "planned,in_progress,shipped";
    return "rejected,duplicate";
  }, [boardTab]);

  const boardRequestKey = `${statusQueryForTab}|${typeFilter}|${impactFilter}|${debouncedQuery}|${sort}|${page}|${boardTab}`;
  const loading = loadedKey !== boardRequestKey;

  useEffect(() => {
    let cancelled = false;

    listPublicFeedbacks({
      status: statusQueryForTab,
      type: typeFilter !== "all" ? typeFilter : undefined,
      impact_area: impactFilter !== "all" ? impactFilter : undefined,
      q: debouncedQuery || undefined,
      sort,
      page,
      per_page: boardTab === "roadmap" ? 50 : 20,
    })
      .then((res) => {
        if (cancelled) return;
        setItems(Array.isArray(res?.data) ? res.data : []);
        setMeta(res?.meta ?? null);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "تعذر تحميل خارطة الطريق.");
      })
      .finally(() => {
        if (cancelled) return;
        setLoadedKey(boardRequestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [statusQueryForTab, typeFilter, impactFilter, debouncedQuery, sort, page, boardTab, boardRequestKey]);

  const openDetailById = useCallback(async (id: number, seed?: PublicFeedbackItem) => {
    setDetailOpen(true);
    setDetailItem(seed ?? null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const res = await getPublicFeedback(id);
      if (res?.data) setDetailItem(res.data);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "تعذر عرض تفاصيل البند.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleVote = async (item: PublicFeedbackItem) => {
    if (!getStoredToken()) {
      setAuthDialogReason("vote");
      setAuthDialogOpen(true);
      return;
    }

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
      if (detailItem && detailItem.id === item.id) {
        setDetailItem({
          ...detailItem,
          has_voted: res.voted,
          votes_count: res.votes_count,
          unique_tenants_count: res.unique_tenants_count,
          priority_score: res.priority_score,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تسجيل التصويت.");
    } finally {
      setVotingId(null);
    }
  };

  const handleSubmitCta = () => {
    if (!getStoredToken()) {
      setAuthDialogReason("submit");
      setAuthDialogOpen(true);
      return;
    }
    window.location.assign("/admin/feedback");
  };

  const groupedRoadmap = useMemo(() => {
    const map: Record<RoadmapStage, PublicFeedbackItem[]> = {
      planned: [],
      in_progress: [],
      shipped: [],
    };
    for (const item of items) {
      if (item.status === "planned" || item.status === "in_progress" || item.status === "shipped") {
        map[item.status].push(item);
      }
    }
    return map;
  }, [items]);

  const renderCard = (item: PublicFeedbackItem) => (
    <article
      key={item.id}
      className="flex flex-col justify-between gap-4 rounded-[8px] border border-slate-200 bg-white p-4 transition-colors duration-150 hover:border-[var(--mq-pine)]/35 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)] dark:hover:border-[var(--mq-emerald)]/35"
    >
      <button
        type="button"
        onClick={() => void openDetailById(item.id, item)}
        className="space-y-2.5 text-start focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[4px] rounded-[6px] cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            dir="ltr"
            className="font-inter text-xs font-semibold text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
          >
            #{item.id}
          </span>
          <FeedbackTypeBadge type={item.type} />
          <FeedbackStatusBadge status={item.status} />
          <FeedbackImpactAreaBadge impactArea={item.impact_area} />
        </div>

        <h2 className="text-base font-bold leading-snug text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
          {item.title}
        </h2>

        <p className="line-clamp-3 text-sm leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
          {item.description_excerpt}
        </p>

        {item.public_resolution_note ? (
          <p className="rounded-[6px] border border-[var(--mq-pine)]/20 bg-[var(--mq-pine)]/5 px-2.5 py-2 text-xs leading-relaxed text-[var(--mq-pine)] dark:border-[var(--mq-emerald)]/30 dark:bg-[var(--mq-emerald)]/10 dark:text-[var(--mq-canvas)]">
            {item.public_resolution_note}
          </p>
        ) : null}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-[var(--mq-steel)]/15">
        <div className="flex flex-wrap items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-slate-200 bg-[var(--mq-canvas)] px-2.5 text-xs font-semibold text-[var(--mq-text)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
              >
                <Building2 className="h-3.5 w-3.5 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                <span dir="ltr" className="font-inter tabular-nums">
                  {item.unique_tenants_count}
                </span>
                <span>متجر</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              عدد المتاجر الفريدة المتأثرة أو المؤيدة لهذا البند
            </TooltipContent>
          </Tooltip>

          <span
            dir="ltr"
            title="مؤشر الأولوية"
            className="inline-flex min-h-[28px] items-center rounded-full border border-[var(--mq-gold)]/50 bg-[var(--mq-gold)]/15 px-2.5 font-inter text-xs font-semibold text-[var(--mq-text)] tabular-nums dark:border-[var(--mq-gold)]/30 dark:text-[var(--mq-gold)]"
          >
            {formatPriorityScore(item.priority_score)}
          </span>

          {item.duplicate_of_public_id ? (
            <button
              type="button"
              onClick={() => void openDetailById(item.duplicate_of_public_id!)}
              className="inline-flex min-h-[28px] items-center gap-1 text-xs font-semibold text-[var(--mq-pine)] hover:underline dark:text-[var(--mq-emerald)] cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>مكرر لـ</span>
              <span dir="ltr" className="font-inter tabular-nums">
                #{item.duplicate_of_public_id}
              </span>
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void handleVote(item)}
          disabled={votingId === item.id}
          aria-pressed={item.has_voted}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] disabled:opacity-60 cursor-pointer ${
            item.has_voted
              ? "border-[var(--mq-emerald)] bg-[var(--mq-emerald)] text-[var(--mq-obsidian)]"
              : "border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] hover:border-[var(--mq-pine)]/40 hover:bg-[var(--mq-pine)]/5 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:hover:border-[var(--mq-emerald)]/40"
          }`}
        >
          <ThumbsUp className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span dir="ltr" className="font-inter tabular-nums">
            {item.votes_count}
          </span>
        </button>
      </div>
    </article>
  );

  return (
    <TooltipProvider delayDuration={180}>
      <div
        dir="rtl"
        className="min-h-screen bg-[var(--mq-canvas)] text-[var(--mq-text)] dark:bg-[var(--mq-obsidian)] dark:text-[var(--mq-canvas)]"
      >
        {/* Top Bar */}
        <header className="border-b border-slate-200 bg-white dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Link
              href="/"
              className="rounded-[8px] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px]"
            >
              <span className="dark:hidden">
                <MuqtarinLogo size={32} wordmarkVariant="dark" productName="MUQTAREN Cashier" />
              </span>
              <span className="hidden dark:inline-flex">
                <MuqtarinLogo size={32} wordmarkVariant="light" productName="MUQTAREN Cashier" />
              </span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasSession ? (
                <Link
                  href="/admin/feedback"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--mq-emerald)] px-4 text-sm font-bold text-[var(--mq-obsidian)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px]"
                >
                  <MessageSquarePlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>إرسال بلاغ جديد</span>
                </Link>
              ) : (
                <>
                  <Link
                    href="/login?next=/feedback"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-4 text-sm font-semibold text-[var(--mq-text)] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:hover:bg-[var(--mq-elevated)]"
                  >
                    <LogIn className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>دخول التاجر</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSubmitCta}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--mq-emerald)] px-4 text-sm font-bold text-[var(--mq-obsidian)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px] cursor-pointer"
                  >
                    <MessageSquarePlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>اقترح ميزة</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
          {/* Hero */}
          <section className="space-y-2 border-b border-slate-200 pb-6 dark:border-[var(--mq-steel)]/15">
            <h1 className="text-2xl font-extrabold text-[var(--mq-pine)] dark:text-[var(--mq-canvas)] sm:text-3xl">
              خارطة طريق المنتج وبلاغات التجار
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
              صوّت على التحسينات والميزات التي تهم نشاطك، وتابع حالة التنفيذ من مرحلة
              الفرز وحتى الإطلاق. تُعرض البنود العامة فقط دون أي بيانات خاصة بالمتاجر.
            </p>
          </section>

          {/* Tabs + Filters */}
          <div className="space-y-4">
            <FeedbackTabs<BoardTab>
              ariaLabel="أقسام خارطة الطريق"
              value={boardTab}
              onChange={(next) => {
                setBoardTab(next);
                setPage(1);
              }}
              tabs={[
                {
                  value: "voting",
                  label: "قيد التصويت",
                  icon: <Vote className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
                },
                {
                  value: "roadmap",
                  label: "خارطة الطريق",
                  icon: <Map className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
                },
                {
                  value: "archive",
                  label: "مغلقة / مكررة",
                  icon: <Archive className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
                },
              ]}
            />

            <div className="grid grid-cols-1 gap-3 rounded-[8px] border border-slate-200 bg-white p-3.5 md:grid-cols-12 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
              <div className="relative md:col-span-5">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  maxLength={100}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="ابحث في العنوان أو الوصف..."
                  aria-label="بحث في البلاغات العامة"
                  className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] ps-9 pe-3 text-sm text-[var(--mq-text)] placeholder:text-[var(--mq-text-muted)]/70 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] dark:placeholder:text-[var(--mq-muted)]"
                />
              </div>

              <select
                aria-label="تصفية حسب النوع"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] md:col-span-2 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
              >
                <option value="all">كل الأنواع</option>
                {TYPE_ENTRIES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                aria-label="تصفية حسب القسم"
                value={impactFilter}
                onChange={(e) => {
                  setImpactFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-[44px] rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] px-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] md:col-span-3 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
              >
                <option value="all">كل الأقسام</option>
                {IMPACT_AREA_ENTRIES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>

              <div className="relative flex items-center md:col-span-2">
                <ArrowUpDown
                  className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]"
                  strokeWidth={1.75}
                />
                <select
                  aria-label="ترتيب النتائج"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as SortMode);
                    setPage(1);
                  }}
                  className="min-h-[44px] w-full rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] ps-9 pe-3 text-xs font-semibold text-[var(--mq-text)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                >
                  <option value="impact">الأعلى تأثيراً</option>
                  <option value="tenants">الأكثر متاجر</option>
                  <option value="newest">الأحدث</option>
                </select>
              </div>
            </div>
          </div>

          {error ? (
            <div role="alert" className="rounded-[8px] border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-[8px] border border-slate-200 bg-white dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
              <Loader2
                className="h-6 w-6 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]"
                strokeWidth={1.75}
              />
            </div>
          ) : boardTab === "roadmap" ? (
            <section
              role="tabpanel"
              id="feedback-panel-roadmap"
              aria-labelledby="feedback-tab-roadmap"
              className="space-y-4"
            >
              {/* Mobile Stage Tabs */}
              <div className="md:hidden">
                <FeedbackTabs<RoadmapStage>
                  ariaLabel="مراحل خارطة الطريق"
                  value={mobileStage}
                  onChange={setMobileStage}
                  tabs={ROADMAP_STAGES.map((stage) => ({
                    value: stage.key,
                    label: stage.label,
                    count: groupedRoadmap[stage.key].length,
                  }))}
                />
              </div>

              {/* Mobile single column */}
              <div className="space-y-3 md:hidden">
                {groupedRoadmap[mobileStage].length > 0 ? (
                  groupedRoadmap[mobileStage].map(renderCard)
                ) : (
                  <p className="rounded-[8px] border border-slate-200 bg-white px-4 py-8 text-center text-sm text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-steel)]">
                    لا توجد بنود في هذه المرحلة حالياً.
                  </p>
                )}
              </div>

              {/* Desktop 3-column Roadmap */}
              <div className="hidden gap-4 md:grid md:grid-cols-3">
                {ROADMAP_STAGES.map((stage) => (
                  <div
                    key={stage.key}
                    className="flex flex-col gap-3 rounded-[8px] border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)]/60"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-[var(--mq-steel)]/15">
                      <div>
                        <h2 className="text-sm font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                          {stage.label}
                        </h2>
                        <p className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                          {stage.hint}
                        </p>
                      </div>
                      <span
                        dir="ltr"
                        className="inline-flex min-w-[26px] items-center justify-center rounded-full bg-white px-2 py-0.5 font-inter text-xs font-bold text-[var(--mq-pine)] tabular-nums dark:bg-[var(--mq-surface)] dark:text-[var(--mq-emerald)]"
                      >
                        {groupedRoadmap[stage.key].length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {groupedRoadmap[stage.key].length > 0 ? (
                        groupedRoadmap[stage.key].map(renderCard)
                      ) : (
                        <p className="rounded-[8px] border border-dashed border-slate-200 bg-white/60 px-3 py-6 text-center text-xs text-[var(--mq-text-muted)] dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]/40 dark:text-[var(--mq-steel)]">
                          لا توجد بنود في هذه المرحلة حالياً.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <section
              role="tabpanel"
              id={`feedback-panel-${boardTab}`}
              aria-labelledby={`feedback-tab-${boardTab}`}
              className="space-y-4"
            >
              {items.length === 0 ? (
                <div className="rounded-[8px] border border-slate-200 bg-white px-6 py-12 text-center dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                  <p className="text-sm font-semibold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                    لا توجد بنود عامة مطابقة للفلاتر الحالية.
                  </p>
                  <p className="mt-1 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                    جرّب تعديل كلمة البحث أو اختيار قسم آخر.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {items.map(renderCard)}
                </div>
              )}

              {meta && meta.last_page > 1 ? (
                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-semibold text-[var(--mq-text)] transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)] cursor-pointer"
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
                    className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-semibold text-[var(--mq-text)] transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)] cursor-pointer"
                  >
                    التالي
                  </button>
                </div>
              ) : null}
            </section>
          )}
        </main>

        {/* Public Detail Drawer (zero PII, zero attachments) */}
        <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
          <SheetContent
            side="left"
            hideCloseButton
            className="flex h-full w-full flex-col overflow-y-auto border-e border-slate-200 bg-[var(--mq-canvas)] p-0 sm:max-w-lg dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-obsidian)]"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
              <SheetHeader className="min-w-0 flex-1 space-y-1.5 text-start sm:text-start">
                {detailItem ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className="font-inter text-xs font-bold text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
                    >
                      #{detailItem.id}
                    </span>
                    <FeedbackTypeBadge type={detailItem.type} />
                    <FeedbackStatusBadge status={detailItem.status} />
                  </div>
                ) : null}
                <SheetTitle className="text-lg font-extrabold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  {detailItem?.title || "تفاصيل البند"}
                </SheetTitle>
                <SheetDescription className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                  {detailItem ? `تاريخ النشر: ${formatFeedbackDate(detailItem.created_at)}` : ""}
                </SheetDescription>
              </SheetHeader>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                aria-label="إغلاق"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)] cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 space-y-4 p-5">
              {detailError ? (
                <div role="alert" className="rounded-[8px] border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                  {detailError}
                </div>
              ) : null}

              {detailItem ? (
                <>
                  <div className="space-y-2 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <FeedbackImpactAreaBadge impactArea={detailItem.impact_area} />
                      <button
                        type="button"
                        onClick={() => void handleVote(detailItem)}
                        disabled={votingId === detailItem.id}
                        aria-pressed={detailItem.has_voted}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] cursor-pointer ${
                          detailItem.has_voted
                            ? "border-[var(--mq-emerald)] bg-[var(--mq-emerald)] text-[var(--mq-obsidian)]"
                            : "border-slate-200 bg-[var(--mq-canvas)] text-[var(--mq-text)] dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-canvas)]"
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4" strokeWidth={1.75} />
                        <span dir="ltr" className="font-inter tabular-nums">
                          {detailItem.votes_count}
                        </span>
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                      {detailItem.description_excerpt}
                    </p>
                  </div>

                  {detailItem.public_resolution_note ? (
                    <div className="space-y-1.5 rounded-[8px] border border-[var(--mq-emerald)]/40 bg-[var(--mq-emerald)]/10 p-4 dark:border-[var(--mq-emerald)]/35 dark:bg-[var(--mq-emerald)]/15">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]">
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                        <span>ملاحظة الإغلاق / الحل</span>
                      </h3>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        {detailItem.public_resolution_note}
                      </p>
                    </div>
                  ) : null}

                  <div className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4 dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-surface)]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                        <Globe className="h-4 w-4 text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" strokeWidth={1.75} />
                        <span>التحديثات العامة</span>
                      </h3>
                      {detailLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" />
                      ) : null}
                    </div>
                    {detailItem.public_updates && detailItem.public_updates.length > 0 ? (
                      <ol className="space-y-2.5">
                        {detailItem.public_updates.map((upd) => (
                          <li
                            key={upd.id}
                            className="rounded-[8px] border border-[var(--mq-pine)]/20 bg-[var(--mq-canvas)] p-3 dark:border-[var(--mq-emerald)]/25 dark:bg-[var(--mq-graphite)]"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2 text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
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
                        لا توجد تحديثات عامة مضافة بعد.
                      </p>
                    )}
                  </div>
                </>
              ) : detailLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]" />
                </div>
              ) : null}
            </div>
          </SheetContent>
        </Sheet>

        {/* Quick Sign-in Dialog */}
        <Dialog.Root open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--mq-obsidian)]/70 backdrop-blur-xs" />
            <Dialog.Content
              dir="rtl"
              className="fixed top-1/2 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[12px] border border-slate-200 bg-white p-6 text-[var(--mq-text)] focus:outline-none dark:border-[var(--mq-steel)]/25 dark:bg-[var(--mq-surface)] dark:text-[var(--mq-canvas)]"
            >
              <div className="flex items-start justify-between gap-3">
                <Dialog.Title className="text-lg font-extrabold">
                  {authDialogReason === "vote"
                    ? "سجّل دخولك للتصويت"
                    : "سجّل دخولك لإرسال بلاغ"}
                </Dialog.Title>
                <Dialog.Close
                  aria-label="إغلاق"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[8px] text-[var(--mq-text-muted)] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:text-[var(--mq-steel)] dark:hover:bg-[var(--mq-elevated)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </Dialog.Close>
              </div>
              <Dialog.Description className="mt-2 text-sm leading-relaxed text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
                {authDialogReason === "vote"
                  ? "التصويت متاح لأصحاب المتاجر المسجلين فقط لحساب تأثير كل ميزة بعدد المتاجر الفريدة بدقة."
                  : "لإرسال بلاغ جديد وإرفاق صور خاصة بأمان، يرجى تسجيل الدخول إلى لوحة متجرك."}
              </Dialog.Description>
              <div className="mt-5 flex flex-wrap justify-end gap-2.5">
                <Dialog.Close className="inline-flex min-h-[44px] items-center rounded-[8px] border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] dark:border-[var(--mq-steel)]/25 dark:hover:bg-[var(--mq-elevated)] cursor-pointer">
                  إلغاء
                </Dialog.Close>
                <Link
                  href={`/login?next=${encodeURIComponent(
                    authDialogReason === "submit" ? "/admin/feedback" : "/feedback",
                  )}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--mq-emerald)] px-5 text-sm font-bold text-[var(--mq-obsidian)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)]"
                >
                  <LogIn className="h-4 w-4" strokeWidth={1.75} />
                  <span>تسجيل الدخول</span>
                </Link>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </TooltipProvider>
  );
}
