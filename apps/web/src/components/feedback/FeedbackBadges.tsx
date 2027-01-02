"use client";

import {
  Bug,
  Lightbulb,
  Sparkles,
  Clock,
  SearchCheck,
  CalendarClock,
  Loader2,
  CheckCircle2,
  XCircle,
  Copy,
  AlertTriangle,
  Globe,
  Lock,
  Webhook,
  Check,
  AlertCircle,
  SkipForward,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_TYPE_LABELS,
  FEEDBACK_STATUS_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_PRIORITY_LABELS,
  FEEDBACK_IMPACT_AREA_LABELS,
  FEEDBACK_WEBHOOK_STATUS_LABELS,
  type FeedbackType,
  type FeedbackStatus,
  type FeedbackSeverity,
  type FeedbackPriority,
  type FeedbackImpactArea,
  type FeedbackVisibility,
  type FeedbackWebhookStatus,
} from "@/lib/feedback-api";

export function FeedbackTypeBadge({
  type,
  className,
}: {
  type: FeedbackType;
  className?: string;
}) {
  const config: Record<
    FeedbackType,
    { icon: typeof Bug; styles: string }
  > = {
    bug: {
      icon: Bug,
      styles:
        "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
    },
    feature_request: {
      icon: Lightbulb,
      styles:
        "bg-[var(--mq-gold)]/20 text-[var(--mq-text)] border-[var(--mq-gold)]/60 dark:bg-[var(--mq-gold)]/15 dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/30",
    },
    improvement: {
      icon: Sparkles,
      styles:
        "bg-[var(--mq-pine)]/10 text-[var(--mq-pine)] border-[var(--mq-pine)]/25 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/30",
    },
  };

  const entry = config[type] ?? config.improvement;
  const Icon = entry.icon;

  return (
    <span
      className={cn(
        "inline-flex min-h-[24px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        entry.styles,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{FEEDBACK_TYPE_LABELS[type] ?? type}</span>
    </span>
  );
}

export function FeedbackStatusBadge({
  status,
  className,
}: {
  status: FeedbackStatus;
  className?: string;
}) {
  const config: Record<
    FeedbackStatus,
    { icon: typeof Clock; styles: string }
  > = {
    pending: {
      icon: Clock,
      styles:
        "bg-[var(--mq-gold)]/20 text-[var(--mq-text)] border-[var(--mq-gold)]/60 dark:bg-[var(--mq-gold)]/15 dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/30",
    },
    triaged: {
      icon: SearchCheck,
      styles:
        "bg-[var(--mq-pine)]/10 text-[var(--mq-pine)] border-[var(--mq-pine)]/25 dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-canvas)] dark:border-[var(--mq-steel)]/30",
    },
    planned: {
      icon: CalendarClock,
      styles:
        "bg-[var(--mq-pine)]/15 text-[var(--mq-pine)] border-[var(--mq-pine)]/35 dark:bg-[var(--mq-slate)] dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/30",
    },
    in_progress: {
      icon: Loader2,
      styles:
        "bg-[var(--mq-emerald)]/20 text-[var(--mq-obsidian)] border-[var(--mq-emerald)]/50 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/35",
    },
    shipped: {
      icon: CheckCircle2,
      styles:
        "bg-[var(--mq-pine)] text-white border-[var(--mq-pine)] dark:bg-[var(--mq-emerald)] dark:text-[var(--mq-obsidian)] dark:border-[var(--mq-emerald)]",
    },
    rejected: {
      icon: XCircle,
      styles:
        "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
    },
    duplicate: {
      icon: Copy,
      styles:
        "bg-slate-100 text-[var(--mq-text-muted)] border-slate-200 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)] dark:border-[var(--mq-steel)]/25",
    },
  };

  const entry = config[status] ?? config.pending;
  const Icon = entry.icon;

  return (
    <span
      className={cn(
        "inline-flex min-h-[24px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        entry.styles,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{FEEDBACK_STATUS_LABELS[status] ?? status}</span>
    </span>
  );
}

export function FeedbackSeverityBadge({
  severity,
  className,
}: {
  severity?: FeedbackSeverity | null;
  className?: string;
}) {
  if (!severity) return null;

  const styles: Record<FeedbackSeverity, string> = {
    blocker:
      "bg-rose-600 text-white border-rose-600 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40",
    major:
      "bg-[var(--mq-gold)]/25 text-[var(--mq-text)] border-[var(--mq-gold)]/70 dark:bg-[var(--mq-gold)]/15 dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/35",
    minor:
      "bg-slate-100 text-[var(--mq-text-muted)] border-slate-200 dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-steel)] dark:border-[var(--mq-steel)]/25",
  };

  const shortLabel: Record<FeedbackSeverity, string> = {
    blocker: "حرج",
    major: "مرتفع",
    minor: "منخفض",
  };

  return (
    <span
      title={FEEDBACK_SEVERITY_LABELS[severity]}
      className={cn(
        "inline-flex min-h-[22px] items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        styles[severity],
        className,
      )}
    >
      {severity === "blocker" && (
        <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{shortLabel[severity]}</span>
    </span>
  );
}

export function FeedbackPriorityBadge({
  priority,
  className,
}: {
  priority: FeedbackPriority;
  className?: string;
}) {
  const styles: Record<FeedbackPriority, string> = {
    critical:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
    high:
      "bg-[var(--mq-gold)]/25 text-[var(--mq-text)] border-[var(--mq-gold)]/70 dark:bg-[var(--mq-gold)]/15 dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/35",
    medium:
      "bg-[var(--mq-pine)]/10 text-[var(--mq-pine)] border-[var(--mq-pine)]/25 dark:bg-[var(--mq-elevated)] dark:text-[var(--mq-canvas)] dark:border-[var(--mq-steel)]/30",
    low:
      "bg-slate-100 text-[var(--mq-text-muted)] border-slate-200 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)] dark:border-[var(--mq-steel)]/20",
  };

  return (
    <span
      className={cn(
        "inline-flex min-h-[22px] items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        styles[priority] ?? styles.medium,
        className,
      )}
    >
      {FEEDBACK_PRIORITY_LABELS[priority] ?? priority}
    </span>
  );
}

export function FeedbackImpactAreaBadge({
  impactArea,
  className,
}: {
  impactArea: FeedbackImpactArea;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[22px] items-center rounded-full border border-slate-200 bg-[var(--mq-canvas)] px-2.5 py-0.5 text-xs font-medium text-[var(--mq-text-muted)] whitespace-nowrap dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)]",
        className,
      )}
    >
      {FEEDBACK_IMPACT_AREA_LABELS[impactArea] ?? impactArea}
    </span>
  );
}

export function FeedbackVisibilityBadge({
  visibility,
  className,
}: {
  visibility: FeedbackVisibility;
  className?: string;
}) {
  const isPublic = visibility === "public";
  return (
    <span
      className={cn(
        "inline-flex min-h-[22px] items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        isPublic
          ? "bg-[var(--mq-pine)]/10 text-[var(--mq-pine)] border-[var(--mq-pine)]/30 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/35"
          : "bg-slate-100 text-[var(--mq-text-muted)] border-slate-200 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)] dark:border-[var(--mq-steel)]/25",
        className,
      )}
    >
      {isPublic ? (
        <Globe className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Lock className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{isPublic ? "عام" : "خاص"}</span>
    </span>
  );
}

export function FeedbackWebhookStatusBadge({
  status,
  attempts,
  className,
}: {
  status?: FeedbackWebhookStatus;
  attempts?: number;
  className?: string;
}) {
  const value: FeedbackWebhookStatus = status ?? "skipped";
  const config: Record<
    FeedbackWebhookStatus,
    { icon: typeof Webhook; styles: string }
  > = {
    pending: {
      icon: Clock,
      styles:
        "bg-[var(--mq-gold)]/20 text-[var(--mq-text)] border-[var(--mq-gold)]/60 dark:bg-[var(--mq-gold)]/15 dark:text-[var(--mq-gold)] dark:border-[var(--mq-gold)]/30",
    },
    sent: {
      icon: Check,
      styles:
        "bg-[var(--mq-pine)]/10 text-[var(--mq-pine)] border-[var(--mq-pine)]/25 dark:bg-[var(--mq-emerald)]/15 dark:text-[var(--mq-emerald)] dark:border-[var(--mq-emerald)]/30",
    },
    failed: {
      icon: AlertCircle,
      styles:
        "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
    },
    skipped: {
      icon: SkipForward,
      styles:
        "bg-slate-100 text-[var(--mq-text-muted)] border-slate-200 dark:bg-[var(--mq-graphite)] dark:text-[var(--mq-steel)] dark:border-[var(--mq-steel)]/20",
    },
  };

  const entry = config[value];
  const Icon = entry.icon;

  return (
    <span
      className={cn(
        "inline-flex min-h-[22px] items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        entry.styles,
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{FEEDBACK_WEBHOOK_STATUS_LABELS[value]}</span>
      {typeof attempts === "number" && (
        <span dir="ltr" className="font-inter tabular-nums opacity-80">
          {attempts}/3
        </span>
      )}
    </span>
  );
}

export function formatFeedbackDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ar-EG", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatPriorityScore(score?: number | string | null): string {
  const num = Number(score ?? 0);
  if (!Number.isFinite(num)) return "0.00";
  return num.toFixed(2);
}
