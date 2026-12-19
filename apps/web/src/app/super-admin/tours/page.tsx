"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Compass,
  Plus,
  RefreshCw,
  Search,
  Edit2,
  Trash2,
  Sparkles,
  Eye,
  CheckCircle2,
  SkipForward,
  Users,
  ArrowUp,
  ArrowDown,
  Power,
  X,
  Save,
  ShieldCheck,
  AlertCircle,
  Layers,
  MousePointerClick,
} from "lucide-react";
import { authFetch, getStoredUser } from "@/lib/api";
import type {
  GuidedTourStep,
  SuperAdminGuidedTour,
  TourPlacement,
} from "@/lib/tours";
import {
  SaButton,
  SaChip,
  SaField,
  SaInput,
  SaPageHeader,
  SaPanel,
  SaPanelHeader,
  SaSelect,
} from "@/components/super-admin";

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "owner", label: "مالك المتجر" },
  { value: "admin", label: "مدير المتجر" },
  { value: "manager", label: "مشرف فرع" },
  { value: "cashier", label: "كاشير" },
  { value: "driver", label: "مندوب توصيل (driver)" },
  { value: "courier", label: "مندوب توصيل (courier)" },
  { value: "super_admin", label: "مدير المنصة" },
];

const PLACEMENT_OPTIONS: Array<{ value: TourPlacement; label: string }> = [
  { value: "auto", label: "تلقائي ذكي (Auto)" },
  { value: "bottom", label: "أسفل العنصر" },
  { value: "top", label: "أعلى العنصر" },
  { value: "start", label: "بداية السطر (يمين في RTL)" },
  { value: "end", label: "نهاية السطر (يسار في RTL)" },
];

type TourFormState = {
  tour_key: string;
  title: string;
  description: string;
  route_pattern: string;
  is_active: boolean;
  auto_launch: boolean;
  target_roles: string[];
  required_action: string;
  sort_order: number;
  steps: GuidedTourStep[];
};

function createEmptyStep(order: number): GuidedTourStep {
  return {
    step_key: `step_${order}`,
    step_order: order,
    title: "",
    description: "",
    why_it_matters: "",
    action_hint: "",
    target_selector: "",
    placement: "auto",
    is_interactive: false,
    required_action: "",
    mobile_container_hint: "",
    audio_url: "",
  };
}

function createEmptyForm(): TourFormState {
  return {
    tour_key: "",
    title: "",
    description: "",
    route_pattern: "/admin",
    is_active: true,
    auto_launch: false,
    target_roles: ["admin", "owner", "manager"],
    required_action: "",
    sort_order: 100,
    steps: [createEmptyStep(1)],
  };
}

function tourToForm(tour: SuperAdminGuidedTour): TourFormState {
  return {
    tour_key: tour.tour_key,
    title: tour.title,
    description: tour.description ?? "",
    route_pattern: tour.route_pattern,
    is_active: tour.is_active,
    auto_launch: tour.auto_launch,
    target_roles:
      Array.isArray(tour.target_roles) && tour.target_roles.length > 0
        ? [...tour.target_roles]
        : ["admin", "owner", "manager"],
    required_action: tour.required_action ?? "",
    sort_order: Number(tour.sort_order ?? 0),
    steps:
      tour.steps.length > 0
        ? tour.steps.map((s, idx) => ({
            ...s,
            step_order: s.step_order || idx + 1,
            why_it_matters: s.why_it_matters ?? "",
            action_hint: s.action_hint ?? "",
            required_action: s.required_action ?? "",
            mobile_container_hint: s.mobile_container_hint ?? "",
            audio_url: s.audio_url ?? "",
          }))
        : [createEmptyStep(1)],
  };
}

function roleLabel(role: string): string {
  return ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
}

export default function SuperAdminGuidedToursPage() {
  const [tours, setTours] = useState<SuperAdminGuidedTour[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [launchFilter, setLaunchFilter] = useState<"all" | "auto" | "manual">("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTour, setEditingTour] = useState<SuperAdminGuidedTour | null>(null);
  const [form, setForm] = useState<TourFormState>(createEmptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const currentUser = useMemo(
    () => getStoredUser<{ platform_role?: string | null; user_type?: string }>(),
    [],
  );
  const platformRole = currentUser?.platform_role || null;
  const isOwner = !platformRole || platformRole === "owner";

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadTours = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/super-admin/tours");
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: SuperAdminGuidedTour[];
        message?: string;
      } | null;
      if (!res.ok || !Array.isArray(json?.data)) {
        throw new Error(json?.message || "تعذر تحميل الجولات الإرشادية.");
      }
      setTours(json.data);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "تعذر الاتصال بالخادم لتحميل الجولات.",
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch("/api/super-admin/tours");
        const json = (await res.json().catch(() => null)) as {
          status?: string;
          data?: SuperAdminGuidedTour[];
          message?: string;
        } | null;
        if (!active) return;
        if (!res.ok || !Array.isArray(json?.data)) {
          throw new Error(json?.message || "تعذر تحميل الجولات الإرشادية.");
        }
        setTours(json.data);
      } catch (err) {
        if (!active) return;
        showToast(
          "error",
          err instanceof Error ? err.message : "تعذر الاتصال بالخادم لتحميل الجولات.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  const summary = useMemo(() => {
    const total = tours.length;
    const active = tours.filter((t) => t.is_active).length;
    const totalViews = tours.reduce((sum, t) => sum + (t.analytics?.total_views ?? 0), 0);
    const totalReplays = tours.reduce((sum, t) => sum + (t.analytics?.total_replays ?? 0), 0);
    const tracked = tours.filter((t) => (t.analytics?.unique_users ?? 0) > 0);
    const avgCompletion =
      tracked.length > 0
        ? Math.round(
            (tracked.reduce((sum, t) => sum + (t.analytics?.completion_rate ?? 0), 0) /
              tracked.length) *
              10,
          ) / 10
        : 0;
    const avgSkip =
      tracked.length > 0
        ? Math.round(
            (tracked.reduce((sum, t) => sum + (t.analytics?.skip_rate ?? 0), 0) /
              tracked.length) *
              10,
          ) / 10
        : 0;
    return { total, active, totalViews, totalReplays, avgCompletion, avgSkip };
  }, [tours]);

  const filteredTours = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tours.filter((t) => {
      if (statusFilter === "active" && !t.is_active) return false;
      if (statusFilter === "inactive" && t.is_active) return false;
      if (launchFilter === "auto" && !t.auto_launch) return false;
      if (launchFilter === "manual" && t.auto_launch) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.tour_key.toLowerCase().includes(q) ||
        t.route_pattern.toLowerCase().includes(q)
      );
    });
  }, [tours, search, statusFilter, launchFilter]);

  const openCreateModal = () => {
    setEditingTour(null);
    setForm(createEmptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (tour: SuperAdminGuidedTour) => {
    setEditingTour(tour);
    setForm(tourToForm(tour));
    setFormError(null);
    setModalOpen(true);
  };

  const handleToggleActive = async (tour: SuperAdminGuidedTour) => {
    if (!isOwner || busyId !== null) return;
    setBusyId(tour.id);
    try {
      const res = await authFetch(`/api/super-admin/tours/${tour.id}/toggle`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => null)) as {
        data?: SuperAdminGuidedTour;
        message?: string;
      } | null;
      if (!res.ok || !json?.data) {
        throw new Error(json?.message || "تعذر تغيير حالة الجولة.");
      }
      setTours((prev) => prev.map((t) => (t.id === tour.id ? json.data! : t)));
      showToast("success", json.message || "تم تحديث حالة الجولة بنجاح.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "فشل تحديث حالة الجولة.");
    } finally {
      setBusyId(null);
    }
  };

  const handleBumpVersion = async (tour: SuperAdminGuidedTour) => {
    if (!isOwner || busyId !== null) return;
    const confirmed = window.confirm(
      `سيتم رفع إصدار الجولة "${tour.title}" من v${tour.version} إلى v${tour.version + 1}، مما يعرض تنبيه تحديث لطيف للمستخدمين الذين أكملوها سابقاً. هل تريد المتابعة؟`,
    );
    if (!confirmed) return;

    setBusyId(tour.id);
    try {
      const res = await authFetch(`/api/super-admin/tours/${tour.id}/bump-version`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => null)) as {
        data?: SuperAdminGuidedTour;
        message?: string;
      } | null;
      if (!res.ok || !json?.data) {
        throw new Error(json?.message || "تعذر رفع إصدار الجولة.");
      }
      setTours((prev) => prev.map((t) => (t.id === tour.id ? json.data! : t)));
      showToast("success", json.message || `تم رفع الإصدار إلى v${json.data.version}.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "فشل رفع الإصدار.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (tour: SuperAdminGuidedTour) => {
    if (!isOwner || busyId !== null) return;
    const confirmed = window.confirm(
      `هل أنت متأكد من حذف الجولة الإرشادية "${tour.title}" (${tour.tour_key}) نهائياً مع كافة خطواتها؟`,
    );
    if (!confirmed) return;

    setBusyId(tour.id);
    try {
      const res = await authFetch(`/api/super-admin/tours/${tour.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.message || "تعذر حذف الجولة.");
      }
      setTours((prev) => prev.filter((t) => t.id !== tour.id));
      showToast("success", json?.message || "تم حذف الجولة بنجاح.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "فشل حذف الجولة.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleRoleInForm = (role: string) => {
    if (!isOwner) return;
    setForm((prev) => {
      const exists = prev.target_roles.includes(role);
      const next = exists
        ? prev.target_roles.filter((r) => r !== role)
        : [...prev.target_roles, role];
      return { ...prev, target_roles: next };
    });
  };

  const updateStep = (idx: number, patch: Partial<GuidedTourStep>) => {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const addStep = () => {
    setForm((prev) => ({
      ...prev,
      steps: [...prev.steps, createEmptyStep(prev.steps.length + 1)],
    }));
  };

  const removeStep = (idx: number) => {
    setForm((prev) => {
      const remaining = prev.steps.filter((_, i) => i !== idx);
      return {
        ...prev,
        steps: remaining.map((s, i) => ({ ...s, step_order: i + 1 })),
      };
    });
  };

  const moveStep = (idx: number, direction: -1 | 1) => {
    setForm((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.steps.length) return prev;
      const copy = [...prev.steps];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return {
        ...prev,
        steps: copy.map((s, i) => ({ ...s, step_order: i + 1 })),
      };
    });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || saving) return;
    setFormError(null);

    if (!form.title.trim() || !form.tour_key.trim() || !form.route_pattern.trim()) {
      setFormError("يرجى استكمال اسم الجولة والمفتاح البرمجي ومسار الصفحة.");
      return;
    }
    if (!/^[a-z0-9_]+$/.test(form.tour_key.trim())) {
      setFormError("مفتاح الجولة يجب أن يحتوي على حروف إنجليزية صغيرة وأرقام وشرطة سفلية (_) فقط.");
      return;
    }
    if (form.target_roles.length === 0) {
      setFormError("اختر دوراً واحداً على الأقل من الأدوار المستهدفة.");
      return;
    }

    const sanitizedSteps = form.steps.map((s, idx) => ({
      step_key: s.step_key.trim() || `step_${idx + 1}`,
      step_order: idx + 1,
      title: s.title.trim(),
      description: s.description.trim(),
      why_it_matters: s.why_it_matters?.trim() || null,
      action_hint: s.action_hint?.trim() || null,
      target_selector: s.target_selector.trim(),
      placement: s.placement || "auto",
      is_interactive: Boolean(s.is_interactive),
      required_action: s.required_action?.trim() || null,
      mobile_container_hint: s.mobile_container_hint?.trim() || null,
      audio_url: s.audio_url?.trim() || null,
    }));

    const invalidStep = sanitizedSteps.find(
      (s) => !s.title || !s.description || !s.target_selector,
    );
    if (invalidStep) {
      setFormError("تأكد من إدخال العنوان والوصف والمحدد (target_selector) لكل خطوة.");
      return;
    }

    const payload = {
      tour_key: form.tour_key.trim(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      route_pattern: form.route_pattern.trim(),
      is_active: form.is_active,
      auto_launch: form.auto_launch,
      target_roles: form.target_roles,
      required_action: form.required_action.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      steps: sanitizedSteps,
    };

    setSaving(true);
    try {
      const url = editingTour
        ? `/api/super-admin/tours/${editingTour.id}`
        : "/api/super-admin/tours";
      const method = editingTour ? "PUT" : "POST";
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: SuperAdminGuidedTour;
        message?: string;
        errors?: Record<string, string[]>;
      } | null;

      if (!res.ok || !json?.data) {
        const firstValidationErr = json?.errors
          ? Object.values(json.errors).flat()[0]
          : null;
        throw new Error(firstValidationErr || json?.message || "تعذر حفظ بيانات الجولة.");
      }

      if (editingTour) {
        setTours((prev) => prev.map((t) => (t.id === editingTour.id ? json.data! : t)));
      } else {
        setTours((prev) => [...prev, json.data!]);
      }

      setModalOpen(false);
      showToast("success", json.message || "تم حفظ الجولة الإرشادية بنجاح.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <SaPageHeader
        icon={Compass}
        title="إدارة الجولات الإرشادية التفاعلية"
        description="تحكم مركزي في الجولات التفاعلية (Spotlight Tours)، خطواتها، الأدوار المستهدفة، رفع الإصدارات عند تحديث الواجهة، ومتابعة نسب الإكمال والتخطي."
        actions={
          <>
            <SaButton
              type="button"
              variant="secondary"
              onClick={() => void loadTours()}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </SaButton>
            {isOwner ? (
              <SaButton type="button" variant="primary" onClick={openCreateModal}>
                <Plus className="w-3.5 h-3.5" />
                <span>جولة إرشادية جديدة</span>
              </SaButton>
            ) : null}
          </>
        }
      />

      {!isOwner ? (
        <div className="rounded-xl border border-[#F6C667]/60 bg-[#FFFBEB] px-4 py-3 text-xs font-bold text-[#0F4C3A] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#0F4C3A]" />
          <span>
            وضع المعاينة والتحليلات فقط — يمكنك استعراض كافة الجولات والإحصائيات؛ الإنشاء والتعديل ورفع الإصدارات متاح لصلاحية مالك المنصة (Owner).
          </span>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
            toast.type === "success"
              ? "bg-[#ECFDF5] border-[#22C55E]/40 text-[#0F4C3A]"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-[var(--mq-pine,#0F4C3A)]/12 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>الجولات المسجلة</span>
            <Layers className="w-4 h-4 text-[#0F4C3A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">{summary.total}</span>
            <span className="text-xs font-bold text-[#16A34A]">
              ({summary.active} نشطة)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">موزعة على شاشات الإدارة والتوصيل</p>
        </div>

        <div className="bg-white rounded-xl border border-[var(--mq-pine,#0F4C3A)]/12 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>إجمالي المشاهدات</span>
            <Eye className="w-4 h-4 text-[#0F4C3A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">{summary.totalViews}</span>
            <span className="text-xs font-bold text-slate-500">
              إعادة تشغيل: {summary.totalReplays}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">مرات فتح الجولات الفعلية في المتاجر</p>
        </div>

        <div className="bg-white rounded-xl border border-[var(--mq-pine,#0F4C3A)]/12 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>متوسط نسبة الإكمال</span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#0F4C3A]">
              {summary.avgCompletion}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">متوسط المستخدمين الذين أتمّوا كل الخطوات</p>
        </div>

        <div className="bg-white rounded-xl border border-[var(--mq-pine,#0F4C3A)]/12 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>متوسط نسبة التخطي</span>
            <SkipForward className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-700">{summary.avgSkip}%</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">تساعد على تبسيط الجولات الطويلة</p>
        </div>
      </div>

      {/* Filters & Table Panel */}
      <SaPanel>
        <SaPanelHeader
          title="دليل الجولات الإرشادية والتحليلات"
          description="كل جولة مرتبطة بمسار شاشة ومجموعة خطوات موجهة عبر data-tour دون التأثير على استقرار الواجهة."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالعنوان، المفتاح، أو المسار..."
                  className="h-9 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white ps-8 pe-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0F4C3A] w-56"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                aria-label="تصفية حسب الحالة"
                className="h-9 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white px-2.5 text-xs font-bold text-slate-700"
              >
                <option value="all">كل الحالات</option>
                <option value="active">مفعّلة فقط</option>
                <option value="inactive">معطّلة فقط</option>
              </select>
              <select
                value={launchFilter}
                onChange={(e) => setLaunchFilter(e.target.value as "all" | "auto" | "manual")}
                aria-label="تصفية حسب نمط التشغيل"
                className="h-9 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white px-2.5 text-xs font-bold text-slate-700"
              >
                <option value="all">كل أنماط التشغيل</option>
                <option value="auto">تشغيل تلقائي</option>
                <option value="manual">شريط اقتراح / يدوي</option>
              </select>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[var(--mq-canvas,#F8FAFC)] border-b border-[var(--mq-pine,#0F4C3A)]/10 text-slate-600 font-bold">
              <tr>
                <th className="py-3 px-4">الجولة والمسار</th>
                <th className="py-3 px-4">الأدوار والتشغيل</th>
                <th className="py-3 px-4 text-center">الإصدار والحالة</th>
                <th className="py-3 px-4">التحليلات</th>
                <th className="py-3 px-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 font-bold">
                    جاري تحميل الجولات الإرشادية...
                  </td>
                </tr>
              ) : filteredTours.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 font-bold">
                    لا توجد جولات مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              ) : (
                filteredTours.map((tour) => {
                  const analytics = tour.analytics ?? {
                    unique_users: 0,
                    total_views: 0,
                    total_replays: 0,
                    completed_count: 0,
                    skipped_count: 0,
                    completion_rate: 0,
                    skip_rate: 0,
                  };
                  const isBusy = busyId === tour.id;

                  return (
                    <tr key={tour.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-black text-slate-900 text-sm">{tour.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {tour.tour_key}
                          </span>
                          <span dir="ltr" className="text-[#0F4C3A] font-semibold">
                            {tour.route_pattern}
                          </span>
                          <span>• {tour.steps.length} خطوات</span>
                        </div>
                        {tour.description ? (
                          <p className="mt-1 text-[11px] text-slate-500 line-clamp-2 max-w-md">
                            {tour.description}
                          </p>
                        ) : null}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap gap-1 mb-1.5">
                          {(tour.target_roles ?? []).map((role) => (
                            <SaChip key={role} tone="muted">
                              {roleLabel(role)}
                            </SaChip>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SaChip tone={tour.auto_launch ? "gold" : "pine"}>
                            {tour.auto_launch ? "تشغيل تلقائي بأول زيارة" : "شريط اقتراح لطيف"}
                          </SaChip>
                          {tour.required_action ? (
                            <SaChip tone="muted">صلاحية: {tour.required_action}</SaChip>
                          ) : null}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-center">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <SaChip tone="solidPine">v{tour.version}</SaChip>
                          <SaChip tone={tour.is_active ? "emerald" : "danger"}>
                            {tour.is_active ? "مفعّلة" : "معطّلة"}
                          </SaChip>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top min-w-[200px]">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-[#0F4C3A]" />
                            {analytics.unique_users} مستخدم
                          </span>
                          <span>{analytics.total_views} مشاهدة</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mb-1.5">
                          <div
                            className="h-full rounded-full bg-[#16A34A]"
                            style={{ width: `${Math.min(100, Math.max(0, analytics.completion_rate))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-[#0F4C3A]">
                            إكمال: {analytics.completion_rate}%
                          </span>
                          <span className="text-amber-700">تخطي: {analytics.skip_rate}%</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <SaButton
                            type="button"
                            variant="secondary"
                            onClick={() => openEditModal(tour)}
                            disabled={isBusy}
                            title={isOwner ? "تعديل الجولة والخطوات" : "عرض تفاصيل الجولة"}
                          >
                            {isOwner ? (
                              <Edit2 className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>{isOwner ? "تعديل" : "عرض"}</span>
                          </SaButton>

                          {isOwner ? (
                            <>
                              <SaButton
                                type="button"
                                variant="ghost"
                                onClick={() => void handleToggleActive(tour)}
                                disabled={isBusy}
                                title={tour.is_active ? "تعطيل الجولة" : "تفعيل الجولة"}
                              >
                                <Power
                                  className={`w-3.5 h-3.5 ${
                                    tour.is_active ? "text-[#16A34A]" : "text-slate-400"
                                  }`}
                                />
                              </SaButton>
                              <SaButton
                                type="button"
                                variant="ghost"
                                onClick={() => void handleBumpVersion(tour)}
                                disabled={isBusy}
                                title="رفع الإصدار (v+1) لإشعار المستخدمين بالتحديث"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                <span className="text-[11px]">v+1</span>
                              </SaButton>
                              <SaButton
                                type="button"
                                variant="danger"
                                onClick={() => void handleDelete(tour)}
                                disabled={isBusy}
                                title="حذف الجولة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </SaButton>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SaPanel>

      {/* Create / Edit / View Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingTour ? "تعديل الجولة الإرشادية" : "إنشاء جولة إرشادية جديدة"}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[var(--mq-canvas,#F8FAFC)]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center">
                  <Compass className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    {!isOwner
                      ? `تفاصيل الجولة: ${editingTour?.title}`
                      : editingTour
                        ? `تعديل الجولة: ${editingTour.title}`
                        : "إنشاء جولة إرشادية جديدة"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    اضبط مسار الصفحة والأدوار المستهدفة وخطوات التوجيه المربوطة بعناصر data-tour.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                aria-label="إغلاق"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="flex-1 overflow-y-auto p-5 space-y-5">
              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SaField label="اسم الجولة الإرشادية *">
                  <SaInput
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="مثال: جولة نقطة البيع (الكاشير)"
                    disabled={!isOwner}
                    required
                  />
                </SaField>

                <SaField
                  label="المفتاح البرمجي (tour_key) *"
                  hint="حروف إنجليزية صغيرة وأرقام وشرطة سفلية فقط (مثال: admin_pos)"
                >
                  <SaInput
                    dir="ltr"
                    value={form.tour_key}
                    onChange={(e) => setForm((p) => ({ ...p, tour_key: e.target.value }))}
                    placeholder="admin_pos"
                    disabled={!isOwner}
                    required
                  />
                </SaField>

                <SaField
                  label="نمط المسار (route_pattern) *"
                  hint="المسار الذي ترتبط به الجولة (مثال: /admin/pos أو /admin/reports)"
                >
                  <SaInput
                    dir="ltr"
                    value={form.route_pattern}
                    onChange={(e) => setForm((p) => ({ ...p, route_pattern: e.target.value }))}
                    placeholder="/admin/pos"
                    disabled={!isOwner}
                    required
                  />
                </SaField>

                <div className="grid grid-cols-2 gap-3">
                  <SaField label="ترتيب العرض">
                    <SaInput
                      type="number"
                      min={0}
                      max={9999}
                      value={form.sort_order}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, sort_order: Number(e.target.value) || 0 }))
                      }
                      disabled={!isOwner}
                    />
                  </SaField>
                  <SaField label="صلاحية مطلوبة (اختياري)">
                    <SaInput
                      dir="ltr"
                      value={form.required_action}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, required_action: e.target.value }))
                      }
                      placeholder="sales.create"
                      disabled={!isOwner}
                    />
                  </SaField>
                </div>
              </div>

              <SaField label="وصف الجولة (يظهر في مركز المساعدة)">
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  disabled={!isOwner}
                  placeholder="وصف مختصر لما سيتعلمه المستخدم في هذه الجولة..."
                  className="w-full rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F4C3A] disabled:bg-slate-50"
                />
              </SaField>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                  <div className="text-xs font-black text-slate-800">الأدوار المستهدفة</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.map((role) => {
                      const active = form.target_roles.includes(role.value);
                      return (
                        <button
                          key={role.value}
                          type="button"
                          disabled={!isOwner}
                          onClick={() => toggleRoleInForm(role.value)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                            active
                              ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:border-[#0F4C3A]/40"
                          }`}
                        >
                          {role.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
                  <div className="text-xs font-black text-slate-800">خيارات التفعيل والتشغيل</div>
                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                      disabled={!isOwner}
                      className="rounded border-slate-300 text-[#0F4C3A] focus:ring-[#22C55E]"
                    />
                    <span>الجولة مفعّلة ومتاحة للمستخدمين</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.auto_launch}
                      onChange={(e) => setForm((p) => ({ ...p, auto_launch: e.target.checked }))}
                      disabled={!isOwner}
                      className="rounded border-slate-300 text-[#0F4C3A] focus:ring-[#22C55E]"
                    />
                    <span>تشغيل تلقائي في أول زيارة (بدلاً من شريط الاقتراح)</span>
                  </label>
                </div>
              </div>

              {/* Steps Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      خطوات الجولة ({form.steps.length})
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      استخدم اسم مفتاح <code className="font-mono">data-tour</code> (مثل{" "}
                      <code className="font-mono">pos-search-input</code>) أو محدد CSS قياسي.
                    </p>
                  </div>
                  {isOwner ? (
                    <SaButton type="button" variant="secondary" onClick={addStep}>
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة خطوة</span>
                    </SaButton>
                  ) : null}
                </div>

                <div className="space-y-3">
                  {form.steps.map((step, idx) => (
                    <div
                      key={`${step.step_key}-${idx}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0F4C3A] text-white text-[11px] font-black">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-black text-slate-800">
                            {step.title || `خطوة ${idx + 1}`}
                          </span>
                          {step.is_interactive ? (
                            <SaChip tone="emerald">
                              <MousePointerClick className="w-3 h-3" />
                              تفاعلية
                            </SaChip>
                          ) : null}
                        </div>

                        {isOwner ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveStep(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0F4C3A] disabled:opacity-40"
                              title="تحريك لأعلى"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStep(idx, 1)}
                              disabled={idx === form.steps.length - 1}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0F4C3A] disabled:opacity-40"
                              title="تحريك لأسفل"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeStep(idx)}
                              disabled={form.steps.length <= 1}
                              className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:opacity-40"
                              title="حذف الخطوة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <SaField label="عنوان الخطوة *">
                          <SaInput
                            value={step.title}
                            onChange={(e) => updateStep(idx, { title: e.target.value })}
                            placeholder="مثال: البحث السريع بالباركود"
                            disabled={!isOwner}
                            required
                          />
                        </SaField>
                        <SaField label="محدد العنصر (data-tour) *">
                          <SaInput
                            dir="ltr"
                            value={step.target_selector}
                            onChange={(e) => updateStep(idx, { target_selector: e.target.value })}
                            placeholder="pos-search-input"
                            disabled={!isOwner}
                            required
                          />
                        </SaField>
                        <SaField label="موضع البطاقة">
                          <SaSelect
                            value={step.placement}
                            onChange={(e) =>
                              updateStep(idx, { placement: e.target.value as TourPlacement })
                            }
                            disabled={!isOwner}
                          >
                            {PLACEMENT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </SaSelect>
                        </SaField>
                      </div>

                      <SaField label="الشرح العملي للخطوة *">
                        <textarea
                          rows={2}
                          value={step.description}
                          onChange={(e) => updateStep(idx, { description: e.target.value })}
                          disabled={!isOwner}
                          placeholder="اشرح باختصار ماذا يفعل هذا العنصر للموظف أو التاجر..."
                          className="w-full rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F4C3A] disabled:bg-slate-100"
                          required
                        />
                      </SaField>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <SaField label="لماذا يهمك هذا؟ (اختياري)">
                          <SaInput
                            value={step.why_it_matters ?? ""}
                            onChange={(e) => updateStep(idx, { why_it_matters: e.target.value })}
                            placeholder="مثال: يوفر وقت الكاشير ويمنع أخطاء التسعير"
                            disabled={!isOwner}
                          />
                        </SaField>
                        <SaField label="تلميح الإجراء (اختياري)">
                          <SaInput
                            value={step.action_hint ?? ""}
                            onChange={(e) => updateStep(idx, { action_hint: e.target.value })}
                            placeholder="مثال: جرّب كتابة أول 3 حروف أو الضغط على F5"
                            disabled={!isOwner}
                          />
                        </SaField>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                        <SaField label="رابط الشرح الصوتي MP3 (اختياري)">
                          <SaInput
                            dir="ltr"
                            value={step.audio_url ?? ""}
                            onChange={(e) => updateStep(idx, { audio_url: e.target.value })}
                            placeholder="/audio/tours/admin_dashboard/dashboard_kpis.mp3"
                            disabled={!isOwner}
                          />
                        </SaField>
                        {step.audio_url?.trim() ? (
                          <audio
                            controls
                            preload="none"
                            src={step.audio_url.trim()}
                            className="h-9 w-full"
                          />
                        ) : (
                          <div className="text-[11px] text-slate-400 pb-2">
                            يمكن توليد الصوت تلقائياً عبر أمر <code className="font-mono">tours:generate-audio</code>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(step.is_interactive)}
                            onChange={(e) =>
                              updateStep(idx, { is_interactive: e.target.checked })
                            }
                            disabled={!isOwner}
                            className="rounded border-slate-300 text-[#0F4C3A] focus:ring-[#22C55E]"
                          />
                          <span>السماح بالتفاعل المباشر مع العنصر المسلط عليه الضوء</span>
                        </label>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-500">مفتاح الخطوة:</span>
                          <input
                            type="text"
                            dir="ltr"
                            value={step.step_key}
                            onChange={(e) => updateStep(idx, { step_key: e.target.value })}
                            disabled={!isOwner}
                            className="w-36 h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-mono text-slate-700"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <SaButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                  إغلاق
                </SaButton>
                {isOwner ? (
                  <SaButton type="submit" variant="primary" disabled={saving}>
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "جاري الحفظ..." : "حفظ الجولة"}</span>
                  </SaButton>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
