"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  Save,
  Lock,
  Unlock,
  AlertTriangle,
  Edit,
  Trash2,
  Users,
  History,
  Table2,
  ShieldAlert,
  Info,
  RotateCcw,
} from "lucide-react";
import type {
  FraudAlert,
  RaciLetter,
  RaciResponse,
  Role,
  SupervisorOverride,
} from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { HrSubNav } from "@/components/hr/HrSubNav";
import { EmptyState } from "@/components/ui/empty-state";
import { extractApiError } from "@/lib/hr-utils";

interface MatrixPermissionItem {
  action_code: string;
  action_name_ar: string;
  action_name_en: string;
  category: string;
  category_ar: string;
  description: string;
  is_allowed: boolean;
  requires_supervisor_override: boolean;
}

const CATEGORY_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "pos", label: "نقطة البيع" },
  { id: "sales", label: "المبيعات" },
  { id: "customers", label: "العملاء" },
  { id: "inventory", label: "المخزون" },
  { id: "treasury", label: "الخزينة" },
  { id: "hr", label: "الموارد البشرية" },
  { id: "reports", label: "التقارير" },
  { id: "settings", label: "الإعدادات" },
  { id: "storefront", label: "المتجر" },
];

export default function RolesPermissionsPage() {
  const [activeTab, setActiveTab] = useState<"matrix" | "raci" | "overrides" | "fraud">("matrix");

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [matrix, setMatrix] = useState<MatrixPermissionItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  const [raciData, setRaciData] = useState<RaciResponse | null>(null);
  const [raciCategory, setRaciCategory] = useState("all");
  const [raciDraft, setRaciDraft] = useState<Record<string, RaciLetter>>({});
  const [savingRaci, setSavingRaci] = useState(false);
  const [resettingRaci, setResettingRaci] = useState(false);
  const [showResetRaciModal, setShowResetRaciModal] = useState(false);

  const [overrides, setOverrides] = useState<SupervisorOverride[]>([]);
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);

  const [loadingRoles, setLoadingRoles] = useState(true);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [loadingRaci, setLoadingRaci] = useState(false);
  const [loadingOverrides, setLoadingOverrides] = useState(false);
  const [loadingFraud, setLoadingFraud] = useState(false);
  const [savingMatrix, setSavingMatrix] = useState(false);

  const [pageError, setPageError] = useState("");
  const [overridesError, setOverridesError] = useState("");
  const [fraudError, setFraudError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Pending role switch when unsaved changes exist
  const [pendingRoleSwitch, setPendingRoleSwitch] = useState<Role | null>(null);

  // Create / Edit Role Modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleForm, setRoleForm] = useState({ name_ar: "", name_en: "", description: "" });
  const [roleFormError, setRoleFormError] = useState("");
  const [submittingRole, setSubmittingRole] = useState(false);

  // Delete Role Modal
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchRoles = useCallback(async () => {
    setLoadingRoles(true);
    setPageError("");
    try {
      const res = await fetch(`${API_BASE}/rbac/roles`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل قائمة الأدوار"));
        return;
      }
      const list: Role[] = Array.isArray(json.data) ? json.data : [];
      setRoles(list);
      setSelectedRole((prev) => {
        if (prev) {
          const updated = list.find((r) => r.id === prev.id);
          if (updated) return updated;
        }
        return list[0] || null;
      });
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل الأدوار");
    } finally {
      setLoadingRoles(false);
    }
  }, []);

  const fetchMatrix = useCallback(async (roleId: number) => {
    setLoadingMatrix(true);
    setPageError("");
    try {
      const res = await fetch(`${API_BASE}/rbac/roles/${roleId}/permissions`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل مصفوفة صلاحيات الدور"));
        return;
      }
      setMatrix(Array.isArray(json.data) ? json.data : []);
      setIsDirty(false);
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل الصلاحيات");
    } finally {
      setLoadingMatrix(false);
    }
  }, []);

  const fetchRaci = useCallback(async () => {
    setLoadingRaci(true);
    setPageError("");
    try {
      const res = await fetch(`${API_BASE}/rbac/raci`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setPageError(extractApiError(json, "تعذر تحميل مصفوفة RACI"));
        return;
      }
      setRaciData(json.data);
      setRaciDraft({});
    } catch {
      setPageError("تعذر الاتصال بالخادم أثناء تحميل مصفوفة RACI");
    } finally {
      setLoadingRaci(false);
    }
  }, []);

  const fetchOverrides = useCallback(async () => {
    setLoadingOverrides(true);
    setOverridesError("");
    try {
      const res = await fetch(`${API_BASE}/rbac/supervisor-overrides?per_page=50`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setOverridesError(extractApiError(json, "تعذر تحميل سجل موافقات المشرفين"));
        return;
      }
      setOverrides(Array.isArray(json.data) ? json.data : []);
    } catch {
      setOverridesError("تعذر الاتصال بالخادم");
    } finally {
      setLoadingOverrides(false);
    }
  }, []);

  const fetchFraudAlerts = useCallback(async () => {
    setLoadingFraud(true);
    setFraudError("");
    try {
      const res = await fetch(`${API_BASE}/rbac/fraud-alerts`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFraudError(extractApiError(json, "تعذر تحميل تنبيهات الاحتيال"));
        return;
      }
      setFraudAlerts(Array.isArray(json.data) ? json.data : []);
    } catch {
      setFraudError("تعذر الاتصال بالخادم");
    } finally {
      setLoadingFraud(false);
    }
  }, []);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  useEffect(() => {
    if (selectedRole) {
      fetchMatrix(selectedRole.id);
    }
  }, [selectedRole?.id, fetchMatrix]);

  useEffect(() => {
    if (activeTab === "raci") fetchRaci();
    if (activeTab === "overrides") fetchOverrides();
    if (activeTab === "fraud") fetchFraudAlerts();
  }, [activeTab, fetchRaci, fetchOverrides, fetchFraudAlerts]);

  const handleSelectRole = (role: Role) => {
    if (role.id === selectedRole?.id) return;
    if (isDirty) {
      setPendingRoleSwitch(role);
      return;
    }
    setSelectedRole(role);
  };

  const toggleAllowed = (actionCode: string) => {
    setMatrix((prev) =>
      prev.map((item) =>
        item.action_code === actionCode ? { ...item, is_allowed: !item.is_allowed } : item
      )
    );
    setIsDirty(true);
  };

  const toggleOverride = (actionCode: string) => {
    setMatrix((prev) =>
      prev.map((item) =>
        item.action_code === actionCode
          ? { ...item, requires_supervisor_override: !item.requires_supervisor_override }
          : item
      )
    );
    setIsDirty(true);
  };

  const handleSaveMatrix = async () => {
    if (!selectedRole) return;
    if (selectedRole.is_system) {
      showToast("error", "لا يمكن تعديل أدوار النظام العامة. أنشئ دوراً مخصصاً أو انتظر تهيئة أدوار المتجر.");
      return;
    }
    setSavingMatrix(true);
    try {
      const res = await fetch(`${API_BASE}/rbac/matrix`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          role_id: selectedRole.id,
          // CRITICAL FIX: preserve each item's real requires_supervisor_override value!
          permissions: matrix.map((m) => ({
            action_code: m.action_code,
            is_allowed: m.is_allowed,
            requires_supervisor_override: Boolean(m.requires_supervisor_override),
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حفظ مصفوفة الصلاحيات"));
        return;
      }
      setIsDirty(false);
      showToast("success", "تم حفظ مصفوفة الصلاحيات بنجاح");
      fetchRoles();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الحفظ");
    } finally {
      setSavingMatrix(false);
    }
  };

  const openCreateRoleModal = () => {
    setEditingRole(null);
    setRoleForm({ name_ar: "", name_en: "", description: "" });
    setRoleFormError("");
    setShowRoleModal(true);
  };

  const openEditRoleModal = (role: Role) => {
    setEditingRole(role);
    setRoleForm({
      name_ar: role.name_ar || "",
      name_en: role.name_en || "",
      description: role.description || "",
    });
    setRoleFormError("");
    setShowRoleModal(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRole(true);
    setRoleFormError("");
    try {
      const url = editingRole ? `${API_BASE}/rbac/roles/${editingRole.id}` : `${API_BASE}/rbac/roles`;
      const method = editingRole ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name_ar: roleForm.name_ar.trim(),
          name_en: roleForm.name_en.trim(),
          description: roleForm.description.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setRoleFormError(extractApiError(json, "تعذر حفظ الدور"));
        return;
      }
      showToast("success", editingRole ? "تم تحديث الدور بنجاح" : "تم إنشاء الدور بنجاح");
      setShowRoleModal(false);
      await fetchRoles();
      if (!editingRole && json.data?.id) {
        setSelectedRole(json.data);
      }
    } catch {
      setRoleFormError("تعذر الاتصال بالخادم");
    } finally {
      setSubmittingRole(false);
    }
  };

  const confirmDeleteRole = async () => {
    if (!deleteRoleTarget) return;
    setDeletingRole(true);
    try {
      const res = await fetch(`${API_BASE}/rbac/roles/${deleteRoleTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حذف الدور"));
        setDeleteRoleTarget(null);
        return;
      }
      showToast("success", "تم حذف الدور بنجاح");
      if (selectedRole?.id === deleteRoleTarget.id) {
        setSelectedRole(null);
        setIsDirty(false);
      }
      setDeleteRoleTarget(null);
      fetchRoles();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    } finally {
      setDeletingRole(false);
    }
  };

  const handleResolveAlert = async (alert: FraudAlert) => {
    try {
      const res = await fetch(`${API_BASE}/rbac/fraud-alerts/${alert.id}/resolve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر تسوية التنبيه"));
        return;
      }
      showToast("success", "تم تسوية التنبيه بنجاح");
      fetchFraudAlerts();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    }
  };

  const handleUnlockShift = async (cashierId: number) => {
    try {
      const res = await fetch(`${API_BASE}/rbac/shift-lockout/unlock`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ cashier_id: cashierId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر فك قفل الوردية"));
        return;
      }
      showToast("success", "تم إلغاء قفل الوردية بنجاح");
      fetchFraudAlerts();
    } catch {
      showToast("error", "تعذر الاتصال بالخادم");
    }
  };

  const filteredMatrix = matrix.filter((item) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        item.action_name_ar.toLowerCase().includes(q) ||
        item.action_name_en.toLowerCase().includes(q) ||
        item.action_code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredRaciRows = (raciData?.rows || []).filter((r) =>
    raciCategory === "all" ? true : r.category === raciCategory
  );

  const RACI_CYCLE: RaciLetter[] = ["A", "R", "C", "I", "—"];
  const raciDraftKeys = Object.keys(raciDraft);
  const raciDirtyCount = raciDraftKeys.length;
  const hasAnyRaciOverride = Boolean(
    raciData?.rows.some((row) => Object.values(row.assignments).some((cell) => cell.is_override))
  );

  const getEffectiveRaciLetter = (actionCode: string, roleId: number, serverLetter: RaciLetter): RaciLetter => {
    const key = `${actionCode}:${roleId}`;
    return raciDraft[key] ?? serverLetter;
  };

  const cycleRaciCell = (actionCode: string, roleId: number, serverLetter: RaciLetter) => {
    if (!raciData?.has_native_raci_table) return;
    const key = `${actionCode}:${roleId}`;
    const current = raciDraft[key] ?? serverLetter;
    const idx = RACI_CYCLE.indexOf(current);
    const next = RACI_CYCLE[(idx + 1) % RACI_CYCLE.length];

    setRaciDraft((prev) => {
      const copy = { ...prev };
      if (next === serverLetter) {
        delete copy[key];
      } else {
        copy[key] = next;
      }
      return copy;
    });
  };

  const handleSaveRaci = async () => {
    if (raciDirtyCount === 0) return;
    setSavingRaci(true);
    try {
      const assignments = Object.entries(raciDraft).map(([key, raci]) => {
        const sepIdx = key.lastIndexOf(":");
        return {
          action_code: key.slice(0, sepIdx),
          role_id: Number(key.slice(sepIdx + 1)),
          raci,
        };
      });

      const res = await fetch(`${API_BASE}/rbac/raci`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ assignments }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر حفظ مصفوفة RACI"));
        return;
      }
      setRaciData(json.data);
      setRaciDraft({});
      showToast("success", "تم حفظ مصفوفة RACI بنجاح");
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء حفظ مصفوفة RACI");
    } finally {
      setSavingRaci(false);
    }
  };

  const handleResetRaci = async () => {
    setResettingRaci(true);
    try {
      const res = await fetch(`${API_BASE}/rbac/raci/reset`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast("error", extractApiError(json, "تعذر إعادة تعيين مصفوفة RACI"));
        return;
      }
      setRaciData(json.data);
      setRaciDraft({});
      setShowResetRaciModal(false);
      showToast("success", "تمت إعادة تعيين مصفوفة RACI للقيم المشتقة افتراضياً");
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء إعادة التعيين");
    } finally {
      setResettingRaci(false);
    }
  };

  const raciBadge = (letter: string, options?: { isOverride?: boolean; isDirtyCell?: boolean }) => {
    const styles: Record<string, string> = {
      A: "bg-[#0F4C3A] text-white dark:bg-emerald-600",
      R: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      C: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      I: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
      "—": "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500",
    };
    return (
      <span
        className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black transition ${
          styles[letter] || styles["—"]
        } ${options?.isDirtyCell ? "ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-slate-900" : ""}`}
      >
        {letter}
        {(options?.isOverride || options?.isDirtyCell) && (
          <span
            className={`absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full border border-white dark:border-slate-900 ${
              options?.isDirtyCell ? "bg-amber-500" : "bg-sky-500"
            }`}
            title={options?.isDirtyCell ? "تعديل غير محفوظ" : "قيمة مخصصة"}
          />
        )}
      </span>
    );
  };

  const enforcementBadge = (level: string) => {
    if (level === "enforced") {
      return (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          مُطبَّق برمجياً
        </span>
      );
    }
    if (level === "partial") {
      return (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
          جزئي (إدارة فقط)
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        مخطط
      </span>
    );
  };

  const isSelectedSystem = Boolean(selectedRole?.is_system);

  return (
    <div dir="rtl" className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6 dark:bg-slate-950">
      {toast && (
        <div
          className={`fixed bottom-5 start-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold shadow-lg ${
            toast.type === "success" ? "bg-[#0F4C3A] text-white dark:bg-emerald-600" : "bg-rose-600 text-white"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="ms-1 opacity-80 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-black text-slate-900 dark:text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            الأدوار والصلاحيات ومصفوفة RACI
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            تحكم دقيق بصلاحيات الإجراءات، ربطها بحسابات المستخدمين والموظفين، وحماية الورديات من الاحتيال.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateRoleModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          إنشاء دور مخصص
        </button>
      </div>

      <HrSubNav />

      {pageError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: "matrix" as const, label: "مصفوفة الصلاحيات", icon: ShieldCheck },
          { id: "raci" as const, label: "مصفوفة RACI", icon: Table2 },
          { id: "overrides" as const, label: "سجل موافقات المشرفين", icon: History },
          { id: "fraud" as const, label: "تنبيهات الاحتيال والأقفال", icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? "bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Permissions Matrix */}
      {activeTab === "matrix" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Roles Sidebar */}
          <div className="space-y-2.5 lg:col-span-4 xl:col-span-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-black text-slate-600 dark:text-slate-300">
                الأدوار ({roles.length})
              </h2>
              <button type="button" onClick={fetchRoles} className="text-slate-400 hover:text-slate-700">
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRoles ? "animate-spin" : ""}`} />
              </button>
            </div>

            {loadingRoles ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
                جاري تحميل الأدوار...
              </div>
            ) : (
              roles.map((role) => {
                const active = selectedRole?.id === role.id;
                return (
                  <div
                    key={role.id}
                    onClick={() => handleSelectRole(role)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && handleSelectRole(role)}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                      active
                        ? "border-[#0F4C3A] bg-emerald-50/70 shadow-sm dark:border-emerald-500 dark:bg-emerald-950/30"
                        : "border-slate-200/80 bg-white hover:border-emerald-200 dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-slate-900 dark:text-white">
                          {role.name_ar}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {role.name_en}
                        </div>
                      </div>
                      {!role.is_system && (
                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => openEditRoleModal(role)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                            title="تعديل الدور"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRoleTarget(role)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            title="حذف الدور"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {role.permissions_count ?? 0} / {role.total_actions ?? 0} صلاحية
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <Users className="h-2.5 w-2.5" />
                        {role.employees_count ?? 0} موظف • {role.users_count ?? 0} مستخدم
                      </span>
                      {role.is_system && (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                          أساسي
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Matrix Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-8 xl:col-span-9 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between dark:border-slate-800">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {selectedRole ? `صلاحيات دور: ${selectedRole.name_ar}` : "اختر دوراً"}
                </h2>
                {isDirty && (
                  <p className="mt-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    لديك تعديلات غير محفوظة — اضغط &quot;حفظ المصفوفة&quot; لتطبيقها.
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={savingMatrix || !selectedRole || isSelectedSystem || !isDirty}
                onClick={handleSaveMatrix}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600"
              >
                <Save className="h-4 w-4" />
                {savingMatrix ? "جاري الحفظ..." : "حفظ المصفوفة"}
              </button>
            </div>

            {/* Filters */}
            <div className="space-y-2.5 border-b border-slate-100 p-3 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم الصلاحية أو الكود..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-xs outline-none focus:border-[#0F4C3A] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORY_FILTERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryFilter(c.id)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      categoryFilter === c.id
                        ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {loadingMatrix ? (
                <div className="p-10 text-center text-xs text-slate-400">جاري تحميل صلاحيات الدور...</div>
              ) : filteredMatrix.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="لا توجد صلاحيات مطابقة"
                  description="جرّب تغيير كلمة البحث أو الفئة لعرض باقي صلاحيات النظام."
                  compact
                />
              ) : (
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                      <th className="px-4 py-3 text-start font-bold">الإجراء / الصلاحية</th>
                      <th className="px-4 py-3 text-center font-bold">القسم</th>
                      <th className="px-4 py-3 text-center font-bold">مسموح؟</th>
                      <th className="px-4 py-3 text-center font-bold">يتطلب موافقة مشرف؟</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredMatrix.map((item) => (
                      <tr key={item.action_code} className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">{item.action_name_ar}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{item.description}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">{item.action_code}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.category_ar}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={isSelectedSystem}
                            onClick={() => toggleAllowed(item.action_code)}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                              item.is_allowed
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_allowed ? "مسموح" : "ممنوع"}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={isSelectedSystem}
                            onClick={() => toggleOverride(item.action_code)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                              item.requires_supervisor_override
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            <Lock className="h-3 w-3" />
                            {item.requires_supervisor_override ? "يتطلب PIN" : "مباشر"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: RACI Matrix */}
      {activeTab === "raci" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-[#0F4C3A] md:flex-row md:items-center md:justify-between dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="leading-relaxed">
                  {raciData?.note_ar ||
                    "مصفوفة RACI محفوظة ويمكن تعديلها مباشرة بالنقر على أي خلية لتدوير القيمة (A ← R ← C ← I ← —)."}
                </p>
                {raciData?.has_native_raci_table && (
                  <p className="text-[11px] font-bold opacity-85">
                    انقر على أي خلية لتغيير الدور. النقطة الزرقاء تعني قيمة مخصصة محفوظة، والحلقة الكهرمانية تعني تعديلاً لم يُحفظ بعد.
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1">{raciBadge("A")} المساءَل</span>
              <span className="inline-flex items-center gap-1">{raciBadge("R")} المنفّذ</span>
              <span className="inline-flex items-center gap-1">{raciBadge("C")} المستشار</span>
              <span className="inline-flex items-center gap-1">{raciBadge("I")} المُطلَع</span>
            </div>
          </div>

          {raciData?.has_native_raci_table && (
            <div
              className={`flex flex-col gap-3 rounded-2xl border p-3.5 text-xs md:flex-row md:items-center md:justify-between ${
                raciDirtyCount > 0
                  ? "border-amber-300 bg-amber-50/90 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
                  : "border-slate-200/80 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {raciDirtyCount > 0 ? (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>لديك ({raciDirtyCount}) تعديل غير محفوظ في مصفوفة RACI. يجب إبقاء دور مساءَل (A) واحد على الأقل لكل إجراء.</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F4C3A] dark:text-emerald-400" />
                    <span>المصفوفة محفوظة ومتوافقة مع قواعد الحوكمة{hasAnyRaciOverride ? " (تحتوي على تخصيصات محفوظة)" : ""}.</span>
                  </>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {raciDirtyCount > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={savingRaci}
                      onClick={() => setRaciDraft({})}
                      className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-300"
                    >
                      تجاهل
                    </button>
                    <button
                      type="button"
                      disabled={savingRaci}
                      onClick={handleSaveRaci}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingRaci ? "جاري الحفظ..." : "حفظ مصفوفة RACI"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={resettingRaci || (!hasAnyRaciOverride && raciDirtyCount === 0)}
                  onClick={() => setShowResetRaciModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  إعادة التعيين للافتراضي
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_FILTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setRaciCategory(c.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                  raciCategory === c.id
                    ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              {loadingRaci ? (
                <div className="p-10 text-center text-xs text-slate-400">جاري بناء مصفوفة RACI...</div>
              ) : !raciData || filteredRaciRows.length === 0 ? (
                <EmptyState
                  icon={Table2}
                  title="لا توجد بيانات لعرضها"
                  description="لم يتم العثور على صلاحيات ضمن هذه الفئة."
                  compact
                />
              ) : (
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                      <th className="px-4 py-3 text-start font-bold">الإجراء / المسؤولية</th>
                      <th className="px-4 py-3 text-center font-bold">حالة التطبيق</th>
                      {raciData.roles.map((r) => (
                        <th key={r.id} className="px-3 py-3 text-center font-bold">
                          <div>{r.name_ar}</div>
                          <div className="text-[10px] font-normal text-slate-400">{r.name_en}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRaciRows.map((row) => {
                      const hasAccountable = raciData.roles.some((r) => {
                        const cell = row.assignments[String(r.id)];
                        const effective = getEffectiveRaciLetter(
                          row.action_code,
                          r.id,
                          cell?.raci || "—"
                        );
                        return effective === "A";
                      });

                      return (
                        <tr
                          key={row.action_code}
                          className={`hover:bg-emerald-50/30 dark:hover:bg-slate-800/40 ${
                            !hasAccountable ? "bg-rose-50/40 dark:bg-rose-950/20" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                              <span>{row.action_name_ar}</span>
                              {!hasAccountable && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  title="قاعدة الحوكمة: يجب تعيين دور مساءَل (A) واحد على الأقل لهذا الإجراء"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  ينقص (A)
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {row.category_ar} • {row.action_code}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">{enforcementBadge(row.enforcement)}</td>
                          {raciData.roles.map((r) => {
                            const cell = row.assignments[String(r.id)];
                            const serverLetter: RaciLetter = cell?.raci || "—";
                            const draftKey = `${row.action_code}:${r.id}`;
                            const isDirtyCell = Object.prototype.hasOwnProperty.call(raciDraft, draftKey);
                            const effectiveLetter = getEffectiveRaciLetter(row.action_code, r.id, serverLetter);

                            return (
                              <td key={r.id} className="px-3 py-3 text-center">
                                {raciData.has_native_raci_table ? (
                                  <button
                                    type="button"
                                    onClick={() => cycleRaciCell(row.action_code, r.id, serverLetter)}
                                    title={`انقر للتغيير (الحالي: ${effectiveLetter}${cell?.derived_raci ? ` • المشتق: ${cell.derived_raci}` : ""})`}
                                    aria-label={`تغيير RACI لإجراء ${row.action_name_ar} ودور ${r.name_ar}`}
                                    className="rounded-lg transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                                  >
                                    {raciBadge(effectiveLetter, {
                                      isOverride: Boolean(cell?.is_override),
                                      isDirtyCell,
                                    })}
                                  </button>
                                ) : (
                                  raciBadge(serverLetter)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Supervisor Overrides Audit */}
      {activeTab === "overrides" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">سجل موافقات المشرفين</h2>
            <button type="button" onClick={fetchOverrides} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 dark:border-slate-700">
              <RefreshCw className={`h-4 w-4 ${loadingOverrides ? "animate-spin" : ""}`} />
            </button>
          </div>
          {overridesError && (
            <div className="m-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              <AlertCircle className="h-4 w-4" />
              <span>{overridesError}</span>
            </div>
          )}
          <div className="overflow-x-auto">
            {loadingOverrides ? (
              <div className="p-10 text-center text-xs text-slate-400">جاري تحميل السجل...</div>
            ) : overrides.length === 0 ? (
              <EmptyState icon={History} title="لا توجد عمليات تفويض مسجلة" description="ستظهر هنا كل موافقة مشرف عبر PIN أو كلمة المرور." compact />
            ) : (
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <th className="px-4 py-3 text-start font-bold">المشرف</th>
                    <th className="px-4 py-3 text-start font-bold">الكاشير</th>
                    <th className="px-4 py-3 text-start font-bold">الإجراء</th>
                    <th className="px-4 py-3 text-start font-bold">السبب</th>
                    <th className="px-4 py-3 text-center font-bold">الحالة</th>
                    <th className="px-4 py-3 text-start font-bold">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overrides.map((ov) => (
                    <tr key={ov.id}>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{ov.supervisor_name}</td>
                      <td className="px-4 py-3">{ov.cashier_name || "—"}</td>
                      <td className="px-4 py-3">{ov.action_name}</td>
                      <td className="px-4 py-3 text-slate-500">{ov.reason || ov.suspicion_reason || "—"}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          ov.is_suspicious
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}>
                          {ov.is_suspicious ? "مشبوه" : "موافق عليه"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {ov.authorized_at ? new Date(ov.authorized_at).toLocaleString("ar-EG") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Fraud Alerts & Shift Lockouts */}
      {activeTab === "fraud" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">تنبيهات الاحتيال وأقفال الورديات</h2>
            <button type="button" onClick={fetchFraudAlerts} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              <RefreshCw className={`h-4 w-4 ${loadingFraud ? "animate-spin" : ""}`} />
            </button>
          </div>
          {fraudError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              <AlertCircle className="h-4 w-4" />
              <span>{fraudError}</span>
            </div>
          )}
          {loadingFraud ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              جاري تحميل التنبيهات...
            </div>
          ) : fraudAlerts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <EmptyState icon={ShieldCheck} title="لا توجد تنبيهات احتيال نشطة" description="حركة الموافقات والتجاوزات طبيعية ولا توجد ورديات مقفلة." compact />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {fraudAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-2xl border p-4 shadow-sm ${
                    alert.is_resolved
                      ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                      : alert.shift_locked
                        ? "border-rose-300 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/30"
                        : "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className={`h-4 w-4 ${alert.shift_locked ? "text-rose-600" : "text-amber-600"}`} />
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {alert.cashier_name || `كاشير #${alert.cashier_id ?? "—"}`}
                      </span>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      alert.is_resolved
                        ? "bg-emerald-100 text-emerald-700"
                        : alert.shift_locked
                          ? "bg-rose-600 text-white"
                          : "bg-amber-100 text-amber-800"
                    }`}>
                      {alert.is_resolved ? "تمت التسوية" : alert.shift_locked ? "وردية مقفلة" : "تحذير"}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{alert.message}</p>
                  {alert.resolved_by && (
                    <p className="mt-2 text-[11px] text-slate-400">تم الحل بواسطة: {alert.resolved_by}</p>
                  )}
                  {!alert.is_resolved && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {alert.shift_locked && alert.cashier_id && (
                        <button
                          type="button"
                          onClick={() => handleUnlockShift(alert.cashier_id!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          فك قفل الوردية
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(alert)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C3A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0A3A2C] dark:bg-emerald-600"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        تسوية التنبيه
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Role Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {editingRole ? "تعديل الدور" : "إنشاء دور مخصص"}
            </h3>
            <form onSubmit={handleSaveRole} className="mt-4 space-y-3 text-xs">
              {roleFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700">
                  {roleFormError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">اسم الدور (بالعربية) *</label>
                <input required value={roleForm.name_ar} onChange={(e) => setRoleForm({ ...roleForm, name_ar: e.target.value })} placeholder="مثال: أمين مخزن" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">اسم الدور (بالإنجليزية) *</label>
                <input required dir="ltr" value={roleForm.name_en} onChange={(e) => setRoleForm({ ...roleForm, name_en: e.target.value })} placeholder="Store Keeper" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-start dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">وصف مختصر</label>
                <textarea rows={2} value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRoleModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إلغاء</button>
                <button type="submit" disabled={submittingRole} className="rounded-xl bg-[#0F4C3A] px-5 py-2 font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 dark:bg-emerald-600">
                  {submittingRole ? "جاري الحفظ..." : editingRole ? "حفظ التعديلات" : "إنشاء الدور"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unsaved Changes Guard Modal */}
      {pendingRoleSwitch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">تعديلات غير محفوظة</h3>
            <p className="mt-1 text-xs text-slate-500">
              لديك تغييرات لم تُحفظ على دور <strong>{selectedRole?.name_ar}</strong>. هل تريد تجاهلها والانتقال إلى{" "}
              <strong>{pendingRoleSwitch.name_ar}</strong>؟
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setPendingRoleSwitch(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">البقاء والحفظ</button>
              <button
                type="button"
                onClick={() => {
                  const next = pendingRoleSwitch;
                  setPendingRoleSwitch(null);
                  setIsDirty(false);
                  setSelectedRole(next);
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 font-bold text-white hover:bg-amber-700"
              >
                تجاهل والانتقال
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Role Modal */}
      {deleteRoleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">تأكيد حذف الدور</h3>
            <p className="mt-1 text-xs text-slate-500">
              هل تريد حذف الدور <strong>{deleteRoleTarget.name_ar}</strong>؟ سيُرفض الحذف تلقائياً إذا كان مرتبطاً بموظفين أو مستخدمين.
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setDeleteRoleTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">إلغاء</button>
              <button type="button" disabled={deletingRole} onClick={confirmDeleteRole} className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60">
                {deletingRole ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Reset RACI Modal */}
      {showResetRaciModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">إعادة تعيين مصفوفة RACI</h3>
            <p className="mt-1 text-xs text-slate-500">
              سيتم حذف جميع التخصيصات المحفوظة في مصفوفة RACI وإرجاع كل القيم للاشتقاق التلقائي من مصفوفة الصلاحيات الحالية. هل تريد المتابعة؟
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowResetRaciModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={resettingRaci}
                onClick={handleResetRaci}
                className="rounded-xl bg-amber-600 px-4 py-2 font-bold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {resettingRaci ? "جاري الإعادة..." : "تأكيد إعادة التعيين"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
