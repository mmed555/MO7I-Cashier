"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { useInventoryPermissions } from "@/lib/use-inventory-permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";

type WarehouseOption = { id: number; code: string; name: string; status: string };

type ScheduleRow = {
  id: number;
  schedule_code: string;
  warehouse_id: number;
  name: string;
  abc_class: "A" | "B" | "C" | "ALL";
  scope: "abc" | "category" | "location_bin" | "all";
  scope_value?: string | null;
  frequency_days: number;
  last_run_at?: string | null;
  next_due_at?: string | null;
  days_until_due?: number | null;
  is_overdue: boolean;
  is_due_soon: boolean;
  is_active: boolean;
  auto_blind: boolean;
  notes?: string | null;
  warehouse?: { id: number; code: string; name: string } | null;
  last_audit?: { id: number; audit_number: string; status: string; completed_at?: string | null } | null;
};

type AbcItem = {
  product_id: number;
  name: string;
  barcode?: string | null;
  category?: string | null;
  unit: string;
  stock_quantity: number;
  unit_cost: number;
  stock_value: number;
  outbound_90d: number;
  abc_class: "A" | "B" | "C";
  score_share_pct: number;
  cumulative_share_pct: number;
  recommended_frequency_days: number;
};

type AbcSummary = {
  A: { count: number; value: number; value_share: number };
  B: { count: number; value: number; value_share: number };
  C: { count: number; value: number; value_share: number };
  total_products: number;
  total_value: number;
  total_outbound_90d: number;
};

const EMPTY_ABC: AbcSummary = {
  A: { count: 0, value: 0, value_share: 0 },
  B: { count: 0, value: 0, value_share: 0 },
  C: { count: 0, value: 0, value_share: 0 },
  total_products: 0,
  total_value: 0,
  total_outbound_90d: 0,
};

const ABC_BADGE: Record<string, string> = {
  A: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
  B: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
  C: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
};

export default function CycleCountsPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const { can } = useInventoryPermissions();

  const [activeTab, setActiveTab] = useState<"schedules" | "abc">("schedules");
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseFilter, setWarehouseFilter] = useState("all");

  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [schedSummary, setSchedSummary] = useState({
    total_schedules: 0,
    active_count: 0,
    overdue_count: 0,
    due_soon_count: 0,
  });

  const [abcItems, setAbcItems] = useState<AbcItem[]>([]);
  const [abcSummary, setAbcSummary] = useState<AbcSummary>(EMPTY_ABC);
  const [abcFilter, setAbcFilter] = useState<"ALL" | "A" | "B" | "C">("ALL");

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string; auditLink?: boolean } | null>(null);
  const [runningId, setRunningId] = useState<number | null>(null);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRow | null>(null);
  const [formWhId, setFormWhId] = useState("");
  const [formName, setFormName] = useState("");
  const [formScope, setFormScope] = useState<"abc" | "category" | "location_bin" | "all">("abc");
  const [formAbcClass, setFormAbcClass] = useState<"A" | "B" | "C" | "ALL">("A");
  const [formScopeValue, setFormScopeValue] = useState("");
  const [formFrequency, setFormFrequency] = useState("7");
  const [formNextDue, setFormNextDue] = useState("");
  const [formAutoBlind, setFormAutoBlind] = useState(true);
  const [formActive, setFormActive] = useState(true);
  const [formNotes, setFormNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) {
          setWarehouses(json.data);
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const whParam = warehouseFilter !== "all" ? `warehouse_id=${warehouseFilter}` : "";
      const abcParams = new URLSearchParams();
      if (warehouseFilter !== "all") abcParams.set("warehouse_id", warehouseFilter);
      if (abcFilter !== "ALL") abcParams.set("abc_class", abcFilter);

      const [schedRes, abcRes] = await Promise.all([
        fetch(`${API_BASE}/inventory/cycle-counts${whParam ? `?${whParam}` : ""}`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/cycle-counts/abc?${abcParams.toString()}`, { headers: getAuthHeaders() }),
      ]);

      const schedJson = await schedRes.json().catch(() => null);
      const abcJson = await abcRes.json().catch(() => null);

      if (!schedRes.ok || schedJson?.status !== "success") {
        throw new Error(schedJson?.message || "تعذّر تحميل جداول الجرد الدوري.");
      }

      setSchedules(Array.isArray(schedJson.data) ? schedJson.data : []);
      if (schedJson.summary) setSchedSummary(schedJson.summary);

      if (abcRes.ok && abcJson?.status === "success") {
        setAbcItems(Array.isArray(abcJson.data) ? abcJson.data : []);
        setAbcSummary(abcJson.summary ?? EMPTY_ABC);
      }
    } catch (err) {
      setLoadError((err as Error)?.message || "حدث خطأ أثناء تحميل البيانات.");
    } finally {
      setIsLoading(false);
    }
  }, [warehouseFilter, abcFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, isSaving]);

  const openCreateModal = (presetClass?: "A" | "B" | "C") => {
    setEditing(null);
    const activeWh = warehouses.find((w) => w.status === "active") ?? warehouses[0];
    setFormWhId(activeWh ? String(activeWh.id) : "");
    const cls = presetClass ?? "A";
    setFormAbcClass(cls);
    setFormScope("abc");
    setFormName(
      cls === "A"
        ? "جرد أسبوعي للأصناف عالية القيمة (A)"
        : cls === "B"
          ? "جرد شهري للأصناف المتوسطة (B)"
          : "جرد ربع سنوي للأصناف البطيئة (C)"
    );
    setFormScopeValue("");
    setFormFrequency(cls === "A" ? "7" : cls === "B" ? "30" : "90");
    setFormNextDue(new Date().toISOString().slice(0, 10));
    setFormAutoBlind(cls === "A");
    setFormActive(true);
    setFormNotes("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (row: ScheduleRow) => {
    setEditing(row);
    setFormWhId(String(row.warehouse_id));
    setFormName(row.name);
    setFormScope(row.scope);
    setFormAbcClass(row.abc_class);
    setFormScopeValue(row.scope_value ?? "");
    setFormFrequency(String(row.frequency_days));
    setFormNextDue(row.next_due_at ? row.next_due_at.slice(0, 10) : "");
    setFormAutoBlind(Boolean(row.auto_blind));
    setFormActive(Boolean(row.is_active));
    setFormNotes(row.notes ?? "");
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formWhId || !formName.trim()) {
      setFormError("يرجى اختيار المستودع وإدخال اسم الجدول.");
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const url = editing
        ? `${API_BASE}/inventory/cycle-counts/${editing.id}`
        : `${API_BASE}/inventory/cycle-counts`;
      const method = editing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          warehouse_id: Number(formWhId),
          name: formName.trim(),
          scope: formScope,
          abc_class: formAbcClass,
          scope_value: formScope === "category" || formScope === "location_bin" ? formScopeValue.trim() || null : null,
          frequency_days: Math.max(1, Number(formFrequency) || 30),
          next_due_at: formNextDue || null,
          auto_blind: formAutoBlind,
          is_active: formActive,
          notes: formNotes.trim() || null,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر حفظ جدول الجرد الدوري.");
      }

      setFeedback({ type: "success", text: json.message || "تم الحفظ بنجاح." });
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormError((err as Error)?.message || "حدث خطأ غير متوقع.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (row: ScheduleRow) => {
    if (!confirm(`هل أنت متأكد من حذف جدول الجرد «${row.name}»؟`)) return;
    try {
      const res = await fetch(`${API_BASE}/inventory/cycle-counts/${row.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر حذف الجدول.");
      }
      setFeedback({ type: "success", text: "تم حذف جدول الجرد الدوري." });
      loadData();
    } catch (err) {
      setFeedback({ type: "error", text: (err as Error)?.message || "فشل الحذف." });
    }
  };

  const handleRunSchedule = async (row: ScheduleRow) => {
    setRunningId(row.id);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/cycle-counts/${row.id}/run`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر إطلاق جلسة الجرد الدوري.");
      }
      setFeedback({
        type: "success",
        text: json.message || "تم إنشاء جلسة الجرد بنجاح.",
        auditLink: true,
      });
      loadData();
    } catch (err) {
      setFeedback({ type: "error", text: (err as Error)?.message || "حدث خطأ." });
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-5 p-4 md:p-6">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
            <CalendarClock className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white md:text-xl">
              جدولة الجرد الدوري وتصنيف ABC
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
              تذكيرات آلية للأصناف عالية القيمة أو كثيرة الحركة مع إطلاق جلسة جرد فعلي بضغطة واحدة
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
          >
            <option value="all">كل المستودعات</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!can("inventory_manage_batches")}
            onClick={() => openCreateModal("A")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600"
          >
            <Plus className="size-3.5" />
            <span>جدول جرد جديد</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
            aria-label="تحديث"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
            <span>{feedback.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {feedback.auditLink && (
              <Link
                href="/admin/inventory/audits"
                className="rounded-lg bg-[#0F4C3A] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#0b3a2c]"
              >
                فتح صفحة الجرد الفعلي ←
              </Link>
            )}
            <button type="button" onClick={() => setFeedback(null)} aria-label="إغلاق">
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Overdue Alert Banner */}
      {schedSummary.overdue_count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              يوجد {formatArNumber(schedSummary.overdue_count)} جدول جرد دوري متأخر عن موعده المحدد ويستدعي المراجعة فوراً.
            </span>
          </div>
        </div>
      )}

      {/* ABC Summary Cards */}
      <div data-tour="cycle-abc-cards" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["A", "B", "C"] as const).map((cls) => {
          const info = abcSummary[cls];
          const meta =
            cls === "A"
              ? { title: "الفئة A — أولوية قصوى", sub: "أعلى 80% من القيمة والحركة · يُنصح أسبوعياً" }
              : cls === "B"
                ? { title: "الفئة B — أولوية متوسطة", sub: "15% التالية · يُنصح شهرياً" }
                : { title: "الفئة C — أولوية منخفضة", sub: "آخر 5% · يُنصح كل 90 يوماً" };

          return (
            <div
              key={cls}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded-lg border px-2 py-0.5 text-xs font-black ${ABC_BADGE[cls]}`}>
                  فئة {cls}
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {formatArNumber(info.value_share)}% من القيمة
                </span>
              </div>
              <div className="mt-2.5 text-sm font-black text-slate-900 dark:text-white">{meta.title}</div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{meta.sub}</div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                <span className="font-black tabular-nums text-slate-900 dark:text-white">
                  {formatArNumber(info.count)} صنف
                </span>
                <span className="font-bold tabular-nums text-slate-600 dark:text-slate-300">
                  {formatArNumber(info.value)} {currencySymbol}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div data-tour="cycle-tabs" className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 w-fit dark:border-slate-700/80 dark:bg-[#0e261d]">
        <button
          type="button"
          onClick={() => setActiveTab("schedules")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === "schedules"
              ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"
          }`}
        >
          <CalendarClock className="size-3.5" />
          <span>جداول الجرد الدوري ({formatArNumber(schedSummary.total_schedules)})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("abc")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === "abc"
              ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"
          }`}
        >
          <BarChart3 className="size-3.5" />
          <span>تحليل الأصناف ABC ({formatArNumber(abcSummary.total_products)})</span>
        </button>
      </div>

      {/* Content */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        {loadError ? (
          <div className="p-10 text-center text-sm font-bold text-rose-600">{loadError}</div>
        ) : isLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : activeTab === "schedules" ? (
          schedules.length === 0 ? (
            <div className="p-12 text-center">
              <CalendarClock className="mx-auto size-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-black text-slate-700 dark:text-slate-200">
                لا توجد جداول جرد دوري حتى الآن
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                أنشئ جدولاً للأصناف من الفئة A ليذكّرك النظام آلياً ويطلق جلسة الجرد بضغطة واحدة.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                    <th className="px-4 py-3 font-black">الجدول</th>
                    <th className="px-3 py-3 font-black">المستودع</th>
                    <th className="px-3 py-3 text-center font-black">النطاق / الفئة</th>
                    <th className="px-3 py-3 text-center font-black">التكرار</th>
                    <th className="px-3 py-3 text-center font-black">الموعد القادم</th>
                    <th className="px-3 py-3 font-black">آخر جلسة</th>
                    <th className="px-3 py-3 text-center font-black">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {schedules.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-900 dark:text-white">{row.name}</span>
                          {!row.is_active && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              موقوف
                            </span>
                          )}
                          {row.auto_blind && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                              جرد أعمى
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                          {row.schedule_code}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold text-slate-700 dark:text-slate-200">
                        {row.warehouse?.name || "—"}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {row.scope === "abc" ? (
                          <span className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${ABC_BADGE[row.abc_class] ?? "bg-slate-100"}`}>
                            تصنيف {row.abc_class}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            {row.scope === "all" ? "كل الأصناف" : row.scope_value || row.scope}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        كل {formatArNumber(row.frequency_days)} يوم
                      </td>
                      <td className="px-3 py-3 text-center">
                        {row.is_overdue ? (
                          <span className="inline-flex rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                            متأخر ({row.next_due_at ? formatArDate(row.next_due_at) : "—"})
                          </span>
                        ) : row.is_due_soon ? (
                          <span className="inline-flex rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            مستحق قريباً ({row.next_due_at ? formatArDate(row.next_due_at) : "—"})
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            {row.next_due_at ? formatArDate(row.next_due_at) : "—"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {row.last_audit ? (
                          <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-300" dir="ltr">
                            {row.last_audit.audit_number}
                          </span>
                        ) : (
                          "لم يُنفذ بعد"
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={runningId === row.id || !can("inventory_create_audit")}
                            onClick={() => handleRunSchedule(row)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#0F4C3A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600"
                          >
                            {runningId === row.id ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
                            <span>بدء الجرد</span>
                          </button>
                          <button
                            type="button"
                            disabled={!can("inventory_manage_batches")}
                            onClick={() => openEditModal(row)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="تعديل"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!can("inventory_manage_batches")}
                            onClick={() => handleDelete(row)}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            aria-label="حذف"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700/80">
              <div className="flex items-center gap-1">
                {(["ALL", "A", "B", "C"] as const).map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setAbcFilter(cls)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      abcFilter === cls
                        ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                        : "bg-slate-100 text-slate-600 dark:bg-[#133327] dark:text-slate-300"
                    }`}
                  >
                    {cls === "ALL" ? "الكل" : `فئة ${cls}`}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                الوزن: 60% قيمة المخزون + 40% معدل السحب خلال 90 يوم
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                    <th className="px-4 py-3 font-black">الصنف</th>
                    <th className="px-3 py-3 text-center font-black">التصنيف</th>
                    <th className="px-3 py-3 text-center font-black">الرصيد</th>
                    <th className="px-3 py-3 text-center font-black">قيمة المخزون</th>
                    <th className="px-3 py-3 text-center font-black">المنصرف (90 يوم)</th>
                    <th className="px-3 py-3 text-center font-black">النسبة التراكمية</th>
                    <th className="px-3 py-3 text-center font-black">الدورية المقترحة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {abcItems.map((it) => (
                    <tr key={it.product_id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/40">
                      <td className="px-4 py-2.5">
                        <div className="font-black text-slate-900 dark:text-white">{it.name}</div>
                        <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                          {it.barcode || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-black ${ABC_BADGE[it.abc_class]}`}>
                          {it.abc_class}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {formatArNumber(it.stock_quantity)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {formatArNumber(it.stock_value)} {currencySymbol}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {formatArNumber(it.outbound_90d)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums text-slate-600 dark:text-slate-300">
                        {formatArNumber(it.cumulative_share_pct)}%
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-[#0F4C3A] dark:text-emerald-300">
                        كل {formatArNumber(it.recommended_frequency_days)} يوم
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Schedule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !isSaving && setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {editing ? "تعديل جدول الجرد الدوري" : "إضافة جدول جرد دوري جديد"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl p-1.5 text-slate-400">
                <X className="size-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  اسم الجدول
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  المستودع
                </label>
                <select
                  value={formWhId}
                  onChange={(e) => setFormWhId(e.target.value)}
                  disabled={Boolean(editing)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold disabled:opacity-60 dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  نطاق الجرد
                </label>
                <select
                  value={formScope}
                  onChange={(e) => setFormScope(e.target.value as typeof formScope)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                >
                  <option value="abc">حسب تصنيف ABC</option>
                  <option value="category">حسب قسم محدد</option>
                  <option value="location_bin">حسب موقع رف/ممر</option>
                  <option value="all">جميع أصناف المستودع</option>
                </select>
              </div>

              {formScope === "abc" && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    الفئة المستهدفة
                  </label>
                  <select
                    value={formAbcClass}
                    onChange={(e) => setFormAbcClass(e.target.value as typeof formAbcClass)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  >
                    <option value="A">فئة A (عالية القيمة والحركة)</option>
                    <option value="B">فئة B (متوسطة)</option>
                    <option value="C">فئة C (منخفضة)</option>
                    <option value="ALL">الكل</option>
                  </select>
                </div>
              )}

              {(formScope === "category" || formScope === "location_bin") && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    {formScope === "category" ? "اسم القسم" : "رمز الرف / الممر"}
                  </label>
                  <input
                    type="text"
                    value={formScopeValue}
                    onChange={(e) => setFormScopeValue(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  التكرار (كل كم يوم)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={formFrequency}
                  onChange={(e) => setFormFrequency(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  الموعد القادم
                </label>
                <input
                  type="date"
                  value={formNextDue}
                  onChange={(e) => setFormNextDue(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-700 dark:text-slate-200">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={formAutoBlind}
                  onChange={(e) => setFormAutoBlind(e.target.checked)}
                  className="size-4 accent-[#0F4C3A]"
                />
                <span>بدء كجرد أعمى تلقائياً</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="size-4 accent-[#0F4C3A]"
                />
                <span>الجدول مفعّل</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-5 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-emerald-600"
              >
                {isSaving && <Loader2 className="size-3.5 animate-spin" />}
                <span>{editing ? "حفظ التعديل" : "إنشاء الجدول"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
