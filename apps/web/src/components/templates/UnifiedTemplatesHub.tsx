"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BellRing,
  Building2,
  CheckCircle2,
  FileText,
  Inbox,
  Layers3,
  MessageSquare,
  Printer,
  SlidersHorizontal,
  Volume2,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { playNotificationChime } from "@/lib/notifications-client";
import { DOCUMENT_TYPES, type DocumentType } from "@/lib/invoice-template-types";
import {
  NotificationsStudio,
  type NotificationsStudioStats,
} from "@/components/templates/NotificationsStudio";
import { WhatsAppTemplatesLibrary } from "@/components/templates/WhatsAppTemplatesLibrary";
import { InvoiceTemplatesStudio } from "@/components/templates/InvoiceTemplatesStudio";
import {
  TemplateRevisionsDrawer,
  type TemplateBranchOption,
  type TemplatePreviewSample,
  type TemplateRevisionType,
  type TemplateRevisionsTarget,
  type TemplateVariableMeta,
} from "@/components/templates/TemplateRevisionsDrawer";

export type UnifiedTemplatesTab = "events" | "messages" | "whatsapp" | "invoices" | "inbox";

const VALID_TABS = new Set<UnifiedTemplatesTab>([
  "events",
  "messages",
  "whatsapp",
  "invoices",
  "inbox",
]);

const VALID_DOC_TYPES = new Set<DocumentType>(DOCUMENT_TYPES.map((d) => d.value));

export interface UnifiedTemplatesHubProps {
  defaultTab?: UnifiedTemplatesTab;
}

function UnifiedTemplatesHubInner({ defaultTab = "events" }: UnifiedTemplatesHubProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab") as UnifiedTemplatesTab | null;
  const activeTab: UnifiedTemplatesTab =
    tabParam && VALID_TABS.has(tabParam) ? tabParam : defaultTab;

  const typeParam = searchParams.get("type") as DocumentType | null;
  const activeDocType: DocumentType | null =
    typeParam && VALID_DOC_TYPES.has(typeParam) ? typeParam : null;

  const eventParam = searchParams.get("event");
  const codeParam = searchParams.get("code");

  const [stats, setStats] = useState<NotificationsStudioStats>({
    totalEvents: 27,
    activeEvents: 0,
    waEnabledEvents: 0,
    unreadInbox: 0,
  });
  const [waCounts, setWaCounts] = useState({ total: 0, active: 0, canonicalTotal: 20 });
  const [eventsRefreshSignal, setEventsRefreshSignal] = useState(0);
  const [waRefreshSignal, setWaRefreshSignal] = useState(0);
  const [invoiceRefreshSignal, setInvoiceRefreshSignal] = useState(0);

  // Unified center meta (single source of truth for tokens, branches & real-data preview)
  const [branches, setBranches] = useState<TemplateBranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [variablesCatalog, setVariablesCatalog] = useState<TemplateVariableMeta[]>([]);
  const [previewSample, setPreviewSample] = useState<TemplatePreviewSample | null>(null);
  const [branchOverridesReady, setBranchOverridesReady] = useState(true);
  const [revisionsTarget, setRevisionsTarget] = useState<TemplateRevisionsTarget | null>(null);

  const selectedBranchName = useMemo(
    () => branches.find((b) => b.id === selectedBranchId)?.name ?? null,
    [branches, selectedBranchId],
  );

  const loadCenterMeta = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/templates/meta`, { headers: getAuthHeaders() });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: {
          branches?: TemplateBranchOption[];
          variables_catalog?: TemplateVariableMeta[];
          branch_overrides_ready?: boolean;
        };
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        if (Array.isArray(json.data.branches)) setBranches(json.data.branches);
        if (Array.isArray(json.data.variables_catalog)) setVariablesCatalog(json.data.variables_catalog);
        setBranchOverridesReady(json.data.branch_overrides_ready ?? true);
      }
    } catch {
      // Child tabs still load their own fallbacks if meta request fails.
    }
  }, []);

  const loadPreviewSample = useCallback(async (branchId: number | null) => {
    try {
      const params = new URLSearchParams();
      if (branchId !== null) params.set("branch_id", String(branchId));
      const qs = params.toString();
      const res = await fetch(`${API_BASE}/templates/preview-sample${qs ? `?${qs}` : ""}`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: TemplatePreviewSample;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setPreviewSample(json.data);
      }
    } catch {
      // Keep previous sample data if preview-sample fails transiently.
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCenterMeta();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCenterMeta]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPreviewSample(selectedBranchId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPreviewSample, selectedBranchId]);

  const navigateTab = useCallback(
    (
      nextTab: UnifiedTemplatesTab,
      opts?: { docType?: DocumentType; eventCode?: string; waCode?: string },
    ) => {
      const params = new URLSearchParams();
      params.set("tab", nextTab);
      if (nextTab === "invoices" && opts?.docType) {
        params.set("type", opts.docType);
      }
      if (nextTab === "messages" && opts?.eventCode) {
        params.set("event", opts.eventCode);
      }
      if (nextTab === "whatsapp" && opts?.waCode) {
        params.set("code", opts.waCode);
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router],
  );

  // When arriving from an alias route like `/admin/notifications?tab=...`, sync seamlessly
  useEffect(() => {
    if (!tabParam && defaultTab === "invoices" && typeParam && VALID_DOC_TYPES.has(typeParam)) {
      return;
    }
  }, [tabParam, defaultTab, typeParam]);

  const handleStatsChange = useCallback((next: NotificationsStudioStats) => {
    setStats(next);
  }, []);

  const handleWaCountChange = useCallback(
    (next: { total: number; active: number; canonicalTotal: number }) => {
      setWaCounts(next);
    },
    [],
  );

  const handleRevisionRestored = useCallback((type: TemplateRevisionType) => {
    if (type === "notification_event") {
      setEventsRefreshSignal((n) => n + 1);
      setWaRefreshSignal((n) => n + 1);
    } else if (type === "whatsapp_template") {
      setWaRefreshSignal((n) => n + 1);
      setEventsRefreshSignal((n) => n + 1);
    } else {
      setInvoiceRefreshSignal((n) => n + 1);
    }
  }, []);

  const tabs: Array<{
    key: UnifiedTemplatesTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: "events", label: "الأحداث والقنوات", icon: SlidersHorizontal, badge: stats.totalEvents || undefined },
    { key: "messages", label: "استوديو الرسائل", icon: FileText },
    { key: "whatsapp", label: "مكتبة واتساب والحملات", icon: MessageSquare, badge: waCounts.total || undefined },
    { key: "invoices", label: "قوالب الفواتير والـ PDF", icon: Printer, badge: DOCUMENT_TYPES.length },
    { key: "inbox", label: "صندوق الوارد", icon: Inbox, badge: stats.unreadInbox || undefined },
  ];

  return (
    <div dir="rtl" className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-5">
      {/* Unified MUQTAREN Header */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm shrink-0">
            <Layers3 className="size-5" />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              مركز القوالب والإشعارات الموحّد
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              إدارة واحدة متزامنة لقواعد <strong>الأحداث والقنوات</strong>، قوالب{" "}
              <strong>الإشعارات والواتساب</strong>، وتصاميم <strong>الفواتير والـ PDF</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 0 && branchOverridesReady && (
            <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-[#0F4C3A]/30 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-800 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300">
              <Building2 className="size-3.5 shrink-0" />
              <select
                value={selectedBranchId === null ? "all" : String(selectedBranchId)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedBranchId(val === "all" ? null : Number(val));
                }}
                aria-label="نطاق الفرع"
                className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="all">كل الفروع (القاعدة العامة)</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={String(branch.id)}>
                    {branch.name}
                    {branch.is_main ? " (رئيسي)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => playNotificationChime("info")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Volume2 className="size-3.5" />
            <span>تجربة الصوت</span>
          </button>
          <button
            type="button"
            onClick={() => playNotificationChime("critical")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
          >
            <BellRing className="size-3.5" />
            <span>صوت حرج</span>
          </button>
          <Link
            href="/admin/whatsapp/settings"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold bg-[#0F4C3A] text-white hover:bg-[#0A3A2C]"
          >
            <MessageSquare className="size-3.5" />
            <span>جلسات واتساب</span>
          </Link>
        </div>
      </div>

      {/* Active Branch Scope Notice */}
      {selectedBranchId !== null && (activeTab === "events" || activeTab === "messages") && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F4C3A] dark:text-emerald-200">
          <span>
            أنت الآن تُعدّل تخصيصات فرع <strong>{selectedBranchName}</strong> فقط. أي حدث غير مخصص
            للفرع سيرث تلقائياً إعدادات القاعدة العامة للمتجر.
          </span>
          <button
            type="button"
            onClick={() => setSelectedBranchId(null)}
            className="font-bold underline cursor-pointer"
          >
            العودة للقاعدة العامة
          </button>
        </div>
      )}

      {/* Unified KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: "الأحداث المفعّلة",
            value: `${stats.activeEvents} / ${stats.totalEvents}`,
            icon: CheckCircle2,
            tone: "text-[#0F4C3A] bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300",
          },
          {
            label: "مفعّلة على واتساب",
            value: String(stats.waEnabledEvents),
            icon: MessageSquare,
            tone: "text-sky-700 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-300",
          },
          {
            label: "قوالب واتساب المحفوظة",
            value: `${waCounts.total} / ${waCounts.canonicalTotal}`,
            icon: FileText,
            tone: "text-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-300",
          },
          {
            label: "أنواع مستندات PDF",
            value: String(DOCUMENT_TYPES.length),
            icon: Printer,
            tone: "text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3"
            >
              <span className={`inline-flex size-10 items-center justify-center rounded-xl shrink-0 ${card.tone}`}>
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tabular-nums">
                  {card.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Unified Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigateTab(item.key)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "bg-[#0F4C3A] text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="size-4" />
              <span>{item.label}</span>
              {typeof item.badge === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : item.key === "inbox" && item.badge > 0
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Studio Surface */}
      <div className={activeTab === "events" || activeTab === "messages" || activeTab === "inbox" ? "block" : "hidden"}>
        <NotificationsStudio
          section={
            activeTab === "events" || activeTab === "messages" || activeTab === "inbox"
              ? activeTab
              : "events"
          }
          initialEventCode={eventParam}
          refreshSignal={eventsRefreshSignal}
          selectedBranchId={selectedBranchId}
          selectedBranchName={selectedBranchName}
          variablesCatalog={variablesCatalog}
          previewSample={previewSample}
          onStatsChange={handleStatsChange}
          onOpenMessageEditor={(code) => navigateTab("messages", { eventCode: code })}
          onOpenWhatsAppTemplate={(waCode) => navigateTab("whatsapp", { waCode })}
          onOpenInvoiceTemplate={(docType) => navigateTab("invoices", { docType })}
          onOpenRevisions={(ev) =>
            setRevisionsTarget({
              type: "notification_event",
              key: ev.code,
              label: ev.name,
              branchId: selectedBranchId,
              branchLabel: selectedBranchName,
            })
          }
          onWhatsAppSynced={() => setWaRefreshSignal((n) => n + 1)}
        />
      </div>

      <div className={activeTab === "whatsapp" ? "block" : "hidden"}>
        <WhatsAppTemplatesLibrary
          highlightCode={codeParam}
          refreshSignal={waRefreshSignal}
          variablesCatalog={variablesCatalog}
          previewSample={previewSample}
          onOpenEvent={(eventCode) => navigateTab("messages", { eventCode })}
          onOpenInvoiceTemplate={(docType) => navigateTab("invoices", { docType })}
          onOpenRevisions={(tpl) =>
            setRevisionsTarget({
              type: "whatsapp_template",
              key: String(tpl.id),
              label: tpl.name,
            })
          }
          onEventsSynced={() => setEventsRefreshSignal((n) => n + 1)}
          onCountChange={handleWaCountChange}
        />
      </div>

      {activeTab === "invoices" && (
        <InvoiceTemplatesStudio
          key={activeDocType || "default"}
          embedded
          docType={activeDocType}
          revisionRefreshSignal={invoiceRefreshSignal}
          onOpenRevisions={(tpl) =>
            setRevisionsTarget({
              type: "invoice_template",
              key: String(tpl.id),
              label: tpl.name,
            })
          }
        />
      )}

      {/* Shared Version History & 1-Click Rollback Drawer */}
      <TemplateRevisionsDrawer
        target={revisionsTarget}
        onClose={() => setRevisionsTarget(null)}
        onRestored={handleRevisionRestored}
      />
    </div>
  );
}

export function UnifiedTemplatesHub({ defaultTab = "events" }: UnifiedTemplatesHubProps) {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="h-[calc(100dvh-6rem)] flex flex-col items-center justify-center gap-3 text-slate-500"
        >
          <span className="size-8 rounded-full border-2 border-[#0F4C3A] border-t-transparent animate-spin" />
          <span className="text-xs font-bold">جاري تحميل مركز القوالب والإشعارات الموحّد...</span>
        </div>
      }
    >
      <UnifiedTemplatesHubInner defaultTab={defaultTab} />
    </Suspense>
  );
}

export default UnifiedTemplatesHub;
