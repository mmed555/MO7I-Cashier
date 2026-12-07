"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  Sliders,
  History,
  AlertOctagon,
  Eye,
  Trash2,
  ReceiptText,
  ShoppingCart,
  Coins,
  Boxes,
  Users,
  Filter,
  Check,
  X
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import type {
  Role,
  ActionDefinition,
  ActionPermission,
  SupervisorOverride,
  FraudAlert,
} from "@mo7i/shared-types";

export default function RolesAndPermissionsPage() {
  const [activeTab, setActiveTab] = useState<"matrix" | "overrides" | "fraud">("matrix");

  // Roles & Actions state
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [actions, setActions] = useState<ActionDefinition[]>([]);
  const [matrixPermissions, setMatrixPermissions] = useState<Record<string, boolean>>({});
  const [isLoadingRoles, setIsLoadingRoles] = useState(true);
  const [isLoadingMatrix, setIsLoadingMatrix] = useState(false);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // New Role modal
  const [isNewRoleOpen, setIsNewRoleOpen] = useState(false);
  const [newRoleAr, setNewRoleAr] = useState("");
  const [newRoleEn, setNewRoleEn] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [isCreatingRole, setIsCreatingRole] = useState(false);

  // Overrides Audit State
  const [overrides, setOverrides] = useState<SupervisorOverride[]>([]);
  const [isLoadingOverrides, setIsLoadingOverrides] = useState(false);
  const [overrideFilterSuspicious, setOverrideFilterSuspicious] = useState(false);

  // Fraud Guard State
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  // Fetch initial roles & actions
  useEffect(() => {
    fetchRolesAndActions();
  }, []);

  // Fetch matrix whenever selectedRole changes
  useEffect(() => {
    if (selectedRole) {
      fetchRoleMatrix(selectedRole.id);
    }
  }, [selectedRole?.id]);

  // Fetch audit or fraud when switching tabs
  useEffect(() => {
    if (activeTab === "overrides") {
      fetchOverrides();
    } else if (activeTab === "fraud") {
      fetchFraudAlerts();
    }
  }, [activeTab, overrideFilterSuspicious]);

  const fetchRolesAndActions = async () => {
    setIsLoadingRoles(true);
    setRolesError(null);
    try {
      const [rolesRes, actionsRes] = await Promise.all([
        fetch(`${API_BASE}/rbac/roles`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/rbac/actions`, { headers: getAuthHeaders() }),
      ]);

      const rolesData = await rolesRes.json().catch(() => null);
      const actionsData = await actionsRes.json().catch(() => null);

      if (!rolesRes.ok || !actionsRes.ok || !rolesData?.success || !actionsData?.success) {
        setRolesError(rolesData?.message || actionsData?.message || "تعذر تحميل الأدوار والصلاحيات. يرجى المحاولة مرة أخرى.");
        return;
      }

      if (rolesData.data) {
        setRoles(rolesData.data);
        if (rolesData.data.length > 0 && !selectedRole) {
          const defaultRole = rolesData.data.find((r: Role) => r.name_en === "Cashier") || rolesData.data[0];
          setSelectedRole(defaultRole);
        }
      }

      if (actionsData.data) {
        setActions(actionsData.data);
      }
    } catch (err) {
      console.error("Failed to load roles and actions", err);
      setRolesError("تعذر الاتصال بالخادم لتحميل الأدوار والصلاحيات.");
    } finally {
      setIsLoadingRoles(false);
    }
  };

  const fetchRoleMatrix = async (roleId: number) => {
    setIsLoadingMatrix(true);
    setRolesError(null);
    try {
      const res = await fetch(`${API_BASE}/rbac/roles/${roleId}/permissions`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setRolesError(data?.message || "تعذر تحميل مصفوفة الصلاحيات للدور المحدد.");
        return;
      }
      if (data.data) {
        const stateMap: Record<string, boolean> = {};
        data.data.forEach((item: any) => {
          stateMap[item.action_code] = item.is_allowed;
        });
        setMatrixPermissions(stateMap);
      }
    } catch (err) {
      console.error("Failed to load role matrix", err);
      setRolesError("تعذر الاتصال بالخادم لتحميل مصفوفة الصلاحيات.");
    } finally {
      setIsLoadingMatrix(false);
    }
  };

  const fetchOverrides = async () => {
    setIsLoadingOverrides(true);
    try {
      const url = overrideFilterSuspicious
        ? `${API_BASE}/rbac/supervisor-overrides?is_suspicious=true`
        : `${API_BASE}/rbac/supervisor-overrides`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.data) {
        setOverrides(data.data);
      }
    } catch (err) {
      console.error("Failed to load overrides", err);
    } finally {
      setIsLoadingOverrides(false);
    }
  };

  const fetchFraudAlerts = async () => {
    setIsLoadingAlerts(true);
    try {
      const res = await fetch(`${API_BASE}/rbac/fraud-alerts`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.data) {
        setFraudAlerts(data.data);
      }
    } catch (err) {
      console.error("Failed to load fraud alerts", err);
    } finally {
      setIsLoadingAlerts(false);
    }
  };

  const handleToggleAction = (actionCode: string) => {
    setMatrixPermissions((prev) => ({
      ...prev,
      [actionCode]: !prev[actionCode],
    }));
  };

  const handleBulkToggle = (allow: boolean) => {
    const updated: Record<string, boolean> = {};
    actions.forEach((a) => {
      updated[a.code] = allow;
    });
    setMatrixPermissions(updated);
  };

  const handleSaveMatrix = async () => {
    if (!selectedRole) return;
    setIsSaving(true);
    setSaveSuccess(false);
    setRolesError(null);

    try {
      const payload = {
        role_id: selectedRole.id,
        permissions: Object.entries(matrixPermissions).map(([code, isAllowed]) => ({
          action_code: code,
          is_allowed: isAllowed,
          requires_supervisor_override: true,
        })),
      };

      const res = await fetch(`${API_BASE}/rbac/matrix`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        fetchRolesAndActions();
      } else {
        setRolesError(data?.message || "تعذر حفظ تعديلات الصلاحيات.");
      }
    } catch (err) {
      console.error("Failed to save permissions matrix", err);
      setRolesError("تعذر الاتصال بالخادم أثناء حفظ مصفوفة الصلاحيات.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleAr || !newRoleEn) return;

    setIsCreatingRole(true);
    try {
      const res = await fetch(`${API_BASE}/rbac/roles`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name_ar: newRoleAr,
          name_en: newRoleEn,
          description: newRoleDesc,
          is_active: true,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setIsNewRoleOpen(false);
        setNewRoleAr("");
        setNewRoleEn("");
        setNewRoleDesc("");
        fetchRolesAndActions();
        setSelectedRole(data.data);
      }
    } catch (err) {
      console.error("Failed to create role", err);
    } finally {
      setIsCreatingRole(false);
    }
  };

  const handleUnlockShift = async (cashierId: number) => {
    try {
      const res = await fetch(`${API_BASE}/rbac/shift-lockout/unlock`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ cashier_id: cashierId, unlocked_by: "مدير المتجر" }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMessage("تم فك قفل وردية الكاشير بنجاح");
        setTimeout(() => setActionSuccessMessage(null), 3000);
        fetchFraudAlerts();
      }
    } catch (err) {
      console.error("Failed to unlock shift", err);
    }
  };

  const handleResolveAlert = async (alertId: number) => {
    try {
      const res = await fetch(`${API_BASE}/rbac/fraud-alerts/${alertId}/resolve`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMessage("تم تأكيد وتسوية الإشعار");
        setTimeout(() => setActionSuccessMessage(null), 3000);
        fetchFraudAlerts();
      }
    } catch (err) {
      console.error("Failed to resolve alert", err);
    }
  };

  // Filtered actions for matrix
  const filteredActions = useMemo(() => {
    return actions.filter((act) => {
      const matchesCategory = categoryFilter === "all" || act.category === categoryFilter;
      const matchesSearch =
        searchQuery === "" ||
        act.name_ar.toLowerCase().includes(searchQuery.toLowerCase()) ||
        act.name_en.toLowerCase().includes(searchQuery.toLowerCase()) ||
        act.code.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [actions, categoryFilter, searchQuery]);

  // Categories list
  const categories = [
    { id: "all", label: "جميع الأقسام", icon: Sliders },
    { id: "pos", label: "نقطة البيع والكاشير", icon: ShoppingCart },
    { id: "sales", label: "المبيعات والفواتير", icon: ReceiptText },
    { id: "treasury", label: "الخزينة والمالية", icon: Coins },
    { id: "inventory", label: "المخزون والتسعير", icon: Boxes },
    { id: "customers", label: "العملاء وحسابات الآجل", icon: Users },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-card p-6 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-foreground">
                إدارة الصلاحيات الدقيقة وتفويضات المشرف
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                مصفوفة الإجراءات الحساسة للكاشيرية، موافقات المشرف برمز التحقق السريع، وحماية الاحتيال وقفل الورديات
              </p>
            </div>
          </div>
        </div>

        {/* Global Tabs */}
        <div className="flex items-center gap-1.5 bg-muted p-1 rounded-xl self-stretch md:self-auto">
          <button
            onClick={() => setActiveTab("matrix")}
            className={`flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "matrix"
                ? "bg-white dark:bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sliders className="w-4 h-4" /> مصفوفة الصلاحيات
          </button>
          <button
            onClick={() => setActiveTab("overrides")}
            className={`flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "overrides"
                ? "bg-white dark:bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="w-4 h-4" /> سجل تدقيق المشرف
          </button>
          <button
            onClick={() => setActiveTab("fraud")}
            className={`flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "fraud"
                ? "bg-white dark:bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-amber-500" /> حماية الاحتيال والورديات
          </button>
        </div>
      </div>

      {rolesError && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {rolesError}
          </span>
          <button
            type="button"
            onClick={() => fetchRolesAndActions()}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-bold hover:bg-rose-50"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {actionSuccessMessage && (
        <div className="p-3.5 bg-[#ECFDF5] dark:bg-[#052E1C]/30 border border-[#BBF7D0] dark:border-[#166534] rounded-xl text-xs text-[#0F4C3A] dark:text-[#BBF7D0] font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary" />
          {actionSuccessMessage}
        </div>
      )}

      {/* TAB 1: PERMISSIONS MATRIX */}
      {activeTab === "matrix" && (
        <div className="space-y-6">
          {/* Roles Selector Bar */}
          <div className="bg-white dark:bg-card p-4 rounded-2xl border border-border shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-primary" /> اختر الدور المراد ضبط صلاحياته:
              </span>
              <button
                onClick={() => setIsNewRoleOpen(true)}
                className="text-xs font-bold text-primary hover:text-primary/80 flex items-center gap-1 bg-primary/10 px-3 py-1.5 rounded-xl transition"
              >
                <Plus className="w-3.5 h-3.5" /> إضافة دور وظيفي جديد
              </button>
            </div>

            {isLoadingRoles ? (
              <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                <RefreshCw className="w-4 h-4 animate-spin text-primary" />
                <span>جاري تحميل الأدوار الوظيفية...</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const isSelected = selectedRole?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedRole(r)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                        isSelected
                          ? "bg-primary text-white border-primary shadow-sm"
                          : "bg-muted/40 hover:bg-muted text-foreground border-border hover:border-primary/40"
                      }`}
                    >
                      <span>{r.name_ar}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                          isSelected ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.name_en}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Matrix Controls & Filters */}
          <div className="bg-white dark:bg-card p-4 rounded-2xl border border-border shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {categories.map((c) => {
                const Icon = c.icon;
                return (
                  <button
                    key={c.id}
                    onClick={() => setCategoryFilter(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
                      categoryFilter === c.id
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background text-muted-foreground hover:text-foreground border-border"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <div className="relative flex-1 md:w-56">
                <Search className="w-3.5 h-3.5 absolute right-3 top-3 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالإجراء أو الرمز..."
                  className="w-full bg-background border border-border rounded-xl pr-9 pl-3 py-2 text-xs outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleBulkToggle(true)}
                  className="px-2.5 py-2 text-[11px] font-bold text-[#0A3A2C] bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534] rounded-xl hover:bg-[#DCFCE7] transition"
                  title="السماح بجميع الإجراءات لهذا الدور"
                >
                  السماح بالكل
                </button>
                <button
                  onClick={() => handleBulkToggle(false)}
                  className="px-2.5 py-2 text-[11px] font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl hover:bg-rose-100 transition"
                  title="تقييد جميع الإجراءات وطلب إذن المشرف"
                >
                  تقييد الكل
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Matrix Table */}
          <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="p-4 bg-muted/30 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <Shield className="w-4 h-4 text-primary" />
                صلاحيات الدور المحدد:{" "}
                <span className="text-primary font-black">{selectedRole?.name_ar}</span>
                {selectedRole?.name_en && (
                  <span className="text-muted-foreground font-mono">({selectedRole.name_en})</span>
                )}
              </div>

              {saveSuccess && (
                <span className="text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-xl flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> تم حفظ التعديلات بنجاح
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-muted/50 text-muted-foreground border-b border-border">
                    <th className="p-4 font-bold">الإجراء الحساس</th>
                    <th className="p-4 font-bold">القسم الوظيفي</th>
                    <th className="p-4 font-bold">طريقة التفويض</th>
                    <th className="p-4 font-bold text-center">حالة الصلاحية</th>
                    <th className="p-4 font-bold text-left pl-6">التبديل المباشر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isLoadingMatrix ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                        <span>جاري تحميل مصفوفة الصلاحيات...</span>
                      </td>
                    </tr>
                  ) : (
                    filteredActions.map((act) => {
                    const isAllowed = !!matrixPermissions[act.code];
                    return (
                      <tr
                        key={act.code}
                        className={`hover:bg-muted/30 transition-colors ${
                          isAllowed ? "bg-[#ECFDF5]/20 dark:bg-[#052E1C]/10" : ""
                        }`}
                      >
                        <td className="p-4">
                          <div className="font-bold text-foreground text-sm flex items-center gap-2">
                            {act.name_ar}
                            <span className="text-[10px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                              {act.code}
                            </span>
                          </div>
                          {act.description && (
                            <p className="text-[11px] text-muted-foreground mt-0.5">{act.description}</p>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-lg bg-muted text-foreground font-medium text-[11px]">
                            {act.category_ar || act.category}
                          </span>
                        </td>
                        <td className="p-4">
                          {act.requires_supervisor_override ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-lg">
                              <KeyRound className="w-3 h-3" /> يتطلب موافقة المشرف (PIN)
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">صلاحية ذاتية عادية</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          {isAllowed ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A3A2C] dark:text-[#86EFAC] bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534] px-3 py-1 rounded-xl">
                              <Check className="w-3.5 h-3.5" /> مسموح بدون إذن
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-1 rounded-xl">
                              <Lock className="w-3.5 h-3.5" /> مقيد (طلب المشرف)
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-left pl-6">
                          <button
                            type="button"
                            onClick={() => handleToggleAction(act.code)}
                            className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors duration-200 ease-in-out ${
                              isAllowed ? "bg-primary justify-start" : "bg-muted-foreground/30 justify-end"
                            }`}
                          >
                            <span className="bg-white w-4 h-4 rounded-full shadow-md transform transition-transform" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>

            {/* Bottom Save Bar */}
            <div className="p-4 bg-muted/20 border-t border-border flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                يتم تطبيق الصلاحيات فورياً على جميع كاشيرية ومستخدمي الدور المحدد.
              </span>
              <button
                type="button"
                onClick={handleSaveMatrix}
                disabled={isSaving}
                className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-primary/20 disabled:opacity-50 transition"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> جاري حفظ التغييرات...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> حفظ مصفوفة الصلاحيات
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SUPERVISOR OVERRIDE AUDIT LOG */}
      {activeTab === "overrides" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-card p-4 rounded-2xl border border-border shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-primary" />
              <h3 className="font-bold text-sm text-foreground">سجل تدقيق موافقات وتجاوزات المشرفين</h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setOverrideFilterSuspicious(!overrideFilterSuspicious)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition flex items-center gap-1.5 ${
                  overrideFilterSuspicious
                    ? "bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                    : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" /> عرض المشبوه فقط
              </button>
              <button
                onClick={fetchOverrides}
                className="p-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground transition"
                title="تحديث السجل"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingOverrides ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-muted/50 text-muted-foreground border-b border-border">
                    <th className="p-3.5 font-bold">التاريخ والوقت</th>
                    <th className="p-3.5 font-bold">المشرف المصرح</th>
                    <th className="p-3.5 font-bold">الكاشير الطالب</th>
                    <th className="p-3.5 font-bold">الإجراء الحساس</th>
                    <th className="p-3.5 font-bold">سبب التجاوز والترخيص</th>
                    <th className="p-3.5 font-bold">عنوان الشبكة</th>
                    <th className="p-3.5 font-bold text-center">حالة الأمان</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overrides.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        لا توجد سجلات تجاوزات مسجلة حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    overrides.map((log) => (
                      <tr
                        key={log.id}
                        className={`hover:bg-muted/30 transition ${
                          log.is_suspicious ? "bg-rose-50/40 dark:bg-rose-950/20" : ""
                        }`}
                      >
                        <td className="p-3.5 font-mono text-muted-foreground">
                          {formatArDate(log.authorized_at, true)}
                        </td>
                        <td className="p-3.5 font-bold text-foreground">
                          <div className="flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-primary" />
                            {log.supervisor_name}
                          </div>
                        </td>
                        <td className="p-3.5 font-medium text-foreground">
                          {log.cashier_name || "كاشير عام"}
                        </td>
                        <td className="p-3.5">
                          <span className="font-bold text-foreground">{log.action_name}</span>
                          <span className="block text-[10px] font-mono text-muted-foreground">
                            {log.action_code}
                          </span>
                        </td>
                        <td className="p-3.5 text-muted-foreground max-w-xs truncate">
                          {log.reason || "تفويض مباشر"}
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-muted-foreground">
                          {log.ip_address || "127.0.0.1"}
                        </td>
                        <td className="p-3.5 text-center">
                          {log.is_suspicious ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-2.5 py-1 rounded-xl">
                              <AlertTriangle className="w-3 h-3 text-rose-600" /> مريب
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A3A2C] bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534] px-2.5 py-1 rounded-xl">
                              <CheckCircle2 className="w-3 h-3 text-primary" /> معتمد
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FRAUD GUARD & SHIFT LOCKOUT */}
      {activeTab === "fraud" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">إجمالي إنذارات الاحتيال</p>
                <p className="text-2xl font-black text-foreground mt-0.5">{formatArNumber(fraudAlerts.length)}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-600">
                <AlertOctagon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">الورديات المقفلة حالياً</p>
                <p className="text-2xl font-black text-foreground mt-0.5">
                  {formatArNumber(fraudAlerts.filter((a) => a.shift_locked && !a.is_resolved).length)}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#22C55E]/10 flex items-center justify-center text-primary">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">الإنذارات التي تم تسويتها</p>
                <p className="text-2xl font-black text-foreground mt-0.5">
                  {formatArNumber(fraudAlerts.filter((a) => a.is_resolved).length)}
                </p>
              </div>
            </div>
          </div>

          {/* Active Alerts List */}
          <div className="bg-white dark:bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="p-4 bg-muted/30 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <AlertOctagon className="w-4 h-4 text-rose-600" />
                سجل إشعارات وتكرار التجاوزات المشبوهة وقفل الورديات
              </div>
              <button
                onClick={fetchFraudAlerts}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                title="تحديث"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAlerts ? "animate-spin" : ""}`} />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-muted/50 text-muted-foreground border-b border-border">
                    <th className="p-3.5 font-bold">التاريخ</th>
                    <th className="p-3.5 font-bold">الكاشير المعني</th>
                    <th className="p-3.5 font-bold">السبب والتكرار</th>
                    <th className="p-3.5 font-bold">مستوى الخطورة</th>
                    <th className="p-3.5 font-bold">حالة الوردية</th>
                    <th className="p-3.5 font-bold text-left pl-6">الإجراء المتاح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {fraudAlerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        لا توجد أي إنذارات احتيال مسجلة. النظام يعمل في حالة أمان ممتازة.
                      </td>
                    </tr>
                  ) : (
                    fraudAlerts.map((alert) => (
                      <tr key={alert.id} className="hover:bg-muted/30 transition">
                        <td className="p-3.5 font-mono text-muted-foreground">
                          {alert.created_at ? formatArDate(alert.created_at, true) : "-"}
                        </td>
                        <td className="p-3.5 font-bold text-foreground">
                          {alert.cashier_name || `كاشير #${alert.cashier_id}`}
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold text-foreground">{alert.message}</p>
                          <span className="text-[10px] text-muted-foreground">
                            عدد التجاوزات: {formatArNumber(alert.frequency_count)} خلال {formatArNumber(alert.time_window_minutes)} دقيقة
                          </span>
                        </td>
                        <td className="p-3.5">
                          {alert.severity === "critical" ? (
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-300">
                              حرج
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-300">
                              تحذير
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">
                          {alert.shift_locked && !alert.is_resolved ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-300 px-2.5 py-1 rounded-xl">
                              <Lock className="w-3 h-3 text-rose-600" /> وردية مقفلة
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-2.5 py-1 rounded-xl">
                              <Unlock className="w-3 h-3 text-primary" /> متاح
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-left pl-6">
                          <div className="flex items-center justify-end gap-2">
                            {alert.shift_locked && !alert.is_resolved && alert.cashier_id && (
                              <button
                                onClick={() => handleUnlockShift(alert.cashier_id!)}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-sm transition"
                              >
                                <Unlock className="w-3 h-3" /> فك قفل الوردية
                              </button>
                            )}

                            {!alert.is_resolved && (
                              <button
                                onClick={() => handleResolveAlert(alert.id)}
                                className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground rounded-xl text-[11px] font-bold transition"
                              >
                                تسوية الإشعار
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW ROLE MODAL */}
      {isNewRoleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Plus className="w-5 h-5 text-primary" /> إضافة دور وظيفي مخصص
              </h3>
              <button
                onClick={() => setIsNewRoleOpen(false)}
                className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الدور (بالعربية)</label>
                <input
                  type="text"
                  value={newRoleAr}
                  onChange={(e) => setNewRoleAr(e.target.value)}
                  placeholder="مثال: مسؤول مبيعات أول"
                  required
                  className="w-full bg-background border border-border rounded-xl p-2.5 text-xs outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الدور (بالإنجليزية)</label>
                <input
                  type="text"
                  value={newRoleEn}
                  onChange={(e) => setNewRoleEn(e.target.value)}
                  placeholder="e.g. Senior Sales Rep"
                  required
                  className="w-full bg-background border border-border rounded-xl p-2.5 text-xs outline-none focus:border-primary font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">الوصف والمهام</label>
                <textarea
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="وصف مختصر لمسؤوليات هذا الدور..."
                  rows={2}
                  className="w-full bg-background border border-border rounded-xl p-2 text-xs outline-none focus:border-primary"
                />
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewRoleOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-muted hover:bg-muted/80 text-foreground transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isCreatingRole}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-primary hover:bg-primary/90 text-white flex items-center gap-1.5 shadow-md shadow-primary/20 disabled:opacity-50 transition"
                >
                  {isCreatingRole ? "جاري الإنشاء..." : "إنشاء الدور"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
