"use client";

import { useEffect, useState } from "react";
import { 
  Building, 
  Search, 
  Plus, 
  ShieldAlert, 
  KeyRound, 
  Smartphone, 
  Globe, 
  Sliders, 
  X, 
  Check, 
  Clock, 
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Ban,
  Trash2,
  Building2,
} from "lucide-react";
import { 
  superAdminApi, 
  type TenantRecord, 
  type SubscriptionPlanRecord, 
  type TenantOverrideRecord, 
  type RegisteredDeviceRecord,
  type CreateTenantDto,
  type CreateDemoTenantDto
} from "@/lib/super-admin-api";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { formatSubscriptionEnd } from "@/lib/format-subscription-end";

export default function TenantsPage() {
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  
  // Create Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    name: "",
    subdomain: "",
    plan_id: "",
    owner_name: "",
    owner_email: "",
    owner_password: "",
    owner_phone: "",
    demo_days: 14,
  });

  // Drawer state for selected tenant
  const [selectedTenant, setSelectedTenant] = useState<TenantRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<"overview" | "overrides" | "devices" | "domain">("overview");
  const [overrides, setOverrides] = useState<TenantOverrideRecord[]>([]);
  const [devices, setDevices] = useState<RegisteredDeviceRecord[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  
  // Override form
  const [newOverride, setNewOverride] = useState({
    key: "max_branches",
    value: "5",
    reason: "ترقية استثنائية من الدعم الفني",
  });

  // Custom domain form
  const [customDomainInput, setCustomDomainInput] = useState("");
  const [domainVerifying, setDomainVerifying] = useState(false);

  // Notifications
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tenantsRes, plansRes] = await Promise.allSettled([
        superAdminApi.listTenants({ per_page: 100 }),
        superAdminApi.listPlans(),
      ]);

      if (tenantsRes.status === "fulfilled") {
        const val = tenantsRes.value;
        const list = Array.isArray(val) ? val : (val && "data" in val && Array.isArray(val.data) ? val.data : []);
        setTenants(list);
      }

      if (plansRes.status === "fulfilled") {
        setPlans(Array.isArray(plansRes.value) ? plansRes.value : []);
      }
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحميل الشركات" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openDrawer = async (tenant: TenantRecord) => {
    setSelectedTenant(tenant);
    setDrawerTab("overview");
    setCustomDomainInput(tenant.domain || "");
    setDrawerLoading(true);
    try {
      const [ovRes, devRes] = await Promise.allSettled([
        superAdminApi.listTenantOverrides(tenant.id),
        superAdminApi.listTenantDevices(tenant.id),
      ]);

      if (ovRes.status === "fulfilled") setOverrides(Array.isArray(ovRes.value) ? ovRes.value : []);
      if (devRes.status === "fulfilled") setDevices(Array.isArray(devRes.value) ? devRes.value : []);
    } catch {
      // Ignore
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSubmitting(true);
    try {
      if (isDemo) {
        await superAdminApi.createDemoTenant({
          name: tenantForm.name,
          owner_name: tenantForm.owner_name || undefined,
          owner_email: tenantForm.owner_email || undefined,
          owner_password: tenantForm.owner_password || "DemoPass@2026",
          plan_id: tenantForm.plan_id ? Number(tenantForm.plan_id) : undefined,
          duration_days: Number(tenantForm.demo_days) || 14,
        });
        setToast({ type: "success", message: "تم إنشاء حساب تجريبي (Demo) بنجاح!" });
      } else {
        await superAdminApi.createTenant({
          name: tenantForm.name,
          subdomain: tenantForm.subdomain || undefined,
          plan_id: tenantForm.plan_id ? Number(tenantForm.plan_id) : undefined,
          owner_name: tenantForm.owner_name,
          owner_email: tenantForm.owner_email,
          owner_password: tenantForm.owner_password,
          owner_phone: tenantForm.owner_phone || undefined,
        });
        setToast({ type: "success", message: "تم إنشاء وتجهيز الشركة الجديدة بنجاح!" });
      }

      setShowCreateModal(false);
      setTenantForm({
        name: "",
        subdomain: "",
        plan_id: "",
        owner_name: "",
        owner_email: "",
        owner_password: "",
        owner_phone: "",
        demo_days: 14,
      });
      loadData();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إنشاء الشركة" });
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleStartImpersonation = async (tenantId: number) => {
    try {
      const res = await superAdminApi.startImpersonation(tenantId);
      setToast({ type: "success", message: `تم بدء جلسة الدعم لشركة ${res.tenant?.name || tenantId}` });
      // Redirect to tenant app dashboard
      window.location.href = "/dashboard";
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل بدء جلسة الدعم الفني" });
    }
  };

  const handleKillSwitch = async (tenantId: number, currentActive: boolean) => {
    const reason = prompt(
      currentActive
        ? "أدخل سبب إيقاف وتجميد حساب هذه الشركة فورياً (Kill Switch):"
        : "أدخل سبب إلغاء التجميد:"
    );
    if (!reason) return;

    try {
      if (currentActive) {
        await superAdminApi.triggerKillSwitch({
          scope: "tenant",
          tenant_id: tenantId,
          reason,
        });
        setToast({ type: "success", message: "تم تفعيل Kill Switch وتجميد الحساب بنجاح!" });
      } else {
        await superAdminApi.updateTenant(tenantId, { is_active: true });
        setToast({ type: "success", message: "تمت إعادة تفعيل حساب الشركة بنجاح" });
      }
      loadData();
      if (selectedTenant && selectedTenant.id === tenantId) {
        setSelectedTenant({ ...selectedTenant, is_active: !currentActive });
      }
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحديث حالة الحساب" });
    }
  };

  const handleAddOverride = async () => {
    if (!selectedTenant) return;
    try {
      await superAdminApi.createTenantOverride(selectedTenant.id, {
        limit_key: newOverride.key,
        value: newOverride.value,
        reason: newOverride.reason,
      });
      setToast({ type: "success", message: "تم إضافة استثناء الباقة بنجاح" });
      const ovRes = await superAdminApi.listTenantOverrides(selectedTenant.id);
      setOverrides(Array.isArray(ovRes) ? ovRes : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إضافة الاستثناء" });
    }
  };

  const handleDeleteOverride = async (overrideId: number) => {
    if (!selectedTenant) return;
    try {
      await superAdminApi.deleteTenantOverride(selectedTenant.id, overrideId);
      setToast({ type: "success", message: "تم حذف الاستثناء" });
      setOverrides(overrides.filter((o) => o.id !== overrideId));
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل حذف الاستثناء" });
    }
  };

  const handleRevokeDevice = async (deviceId: number) => {
    if (!selectedTenant) return;
    try {
      await superAdminApi.revokeTenantDevice(selectedTenant.id, deviceId);
      setToast({ type: "success", message: "تم إلغاء ترخيص الجهاز وطرده من المزامنة" });
      const devRes = await superAdminApi.listTenantDevices(selectedTenant.id);
      setDevices(Array.isArray(devRes) ? devRes : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل سحب الترخيص" });
    }
  };

  const handleApproveDevice = async (deviceId: number) => {
    if (!selectedTenant) return;
    try {
      await superAdminApi.approveTenantDevice(selectedTenant.id, deviceId);
      setToast({ type: "success", message: "تمت الموافقة على الجهاز" });
      const devRes = await superAdminApi.listTenantDevices(selectedTenant.id);
      setDevices(Array.isArray(devRes) ? devRes : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل الموافقة على الجهاز" });
    }
  };

  const handleVerifyCustomDomain = async () => {
    if (!selectedTenant) return;
    setDomainVerifying(true);
    try {
      if (customDomainInput !== selectedTenant.domain) {
        await superAdminApi.updateCustomDomain(selectedTenant.id, customDomainInput || null);
      }
      const res = await superAdminApi.verifyCustomDomain(selectedTenant.id);
      if (res.verified) {
        setToast({ type: "success", message: "تم التحقق من ربط الدومين المخصص بنجاح!" });
      } else {
        setToast({
          type: "error",
          message: `فشل التحقق: يرجى التأكد من توجيه CNAME إلى ${res.expected_cname || "cname.muqtaren.com"}`,
        });
      }
      loadData();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل فحص الدومين المخصص" });
    } finally {
      setDomainVerifying(false);
    }
  };

  const filteredTenants = tenants.filter((t) => {
    const matchesSearch =
      t.name?.toLowerCase().includes(search.toLowerCase()) ||
      t.subdomain?.toLowerCase().includes(search.toLowerCase()) ||
      t.domain?.toLowerCase().includes(search.toLowerCase());

    if (statusFilter === "active") return matchesSearch && t.is_active && !t.is_demo;
    if (statusFilter === "inactive") return matchesSearch && !t.is_active;
    if (statusFilter === "demo") return matchesSearch && t.is_demo;

    return matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-gray-900 flex items-center gap-3">
            <Building className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            إدارة المشتركين والشركات (Tenants Lifecycle)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            إعداد المستأجرين الجدد، الحسابات التجريبية، انتحال الصفة للدعم، وإيقاف الطوارئ (Kill Switch).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            إنشاء شركة جديدة
          </button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div
          className={`p-4 rounded-xl text-sm font-bold flex items-center justify-between ${
            toast.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-xs underline mr-4">
            إغلاق
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-gray-400 absolute right-3 top-3.5" />
          <input
            type="text"
            placeholder="بحث باسم الشركة، الدومين الفرعي أو المخصص..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pr-10 pl-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">كل الحسابات</option>
            <option value="active">نشطة فقط</option>
            <option value="demo">حسابات تجريبية (Demo)</option>
            <option value="inactive">موقوفة / معطلة</option>
          </select>
        </div>
      </div>

      {/* Tenants Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[72rem] text-right text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold">
              <tr>
                <th className="p-4">ID</th>
                <th className="p-4">اسم الشركة</th>
                <th className="p-4">النطاق والربط</th>
                <th className="p-4">الباقة</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">تاريخ الانتهاء</th>
                <th className="p-4 text-center lg:sticky lg:start-0 z-10 bg-gray-50/95 backdrop-blur-sm shadow-[inset_1px_0_0_0_rgb(229_231_235)]">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && <TableSkeleton columns={7} rows={6} cellClassName="p-4" />}
              {!loading &&
                filteredTenants.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-4 font-mono font-bold text-gray-400">#{t.id}</td>
                  <td className="p-4 font-bold text-gray-900">
                    <button
                      onClick={() => openDrawer(t)}
                      className="hover:text-primary transition-colors text-right"
                    >
                      {t.name}
                    </button>
                    {t.is_demo && (
                      <span className="mr-2 inline-block px-2 py-0.5 rounded text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-200">
                        DEMO
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-xs font-mono text-gray-600">
                    <div>{t.subdomain}.muqtaren.com</div>
                    {t.domain && (
                      <div className="text-primary font-bold mt-0.5 flex items-center gap-1">
                        <Globe className="w-3 h-3" /> {t.domain}
                      </div>
                    )}
                  </td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {t.plan?.name || t.subscription_plan || "افتراضية"}
                    </span>
                  </td>
                  <td className="p-4">
                    {t.is_active ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-50 text-green-700 border border-green-200">
                        <Check className="w-3 h-3" /> نشط
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                        <Ban className="w-3 h-3" /> موقوف
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-xs text-gray-500 font-mono">
                    {formatSubscriptionEnd(t.subscription_expires_at)}
                  </td>
                  <td className="p-4 lg:sticky lg:start-0 z-10 bg-white shadow-[inset_1px_0_0_0_rgb(243_244_246)]">
                    <div className="flex flex-wrap items-center justify-center gap-2 min-w-[12rem]">
                      <button
                        onClick={() => openDrawer(t)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-xs font-bold text-gray-700 transition-colors"
                      >
                        إدارة وتفاصيل
                      </button>
                      <button
                        onClick={() => handleStartImpersonation(t.id)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors flex items-center gap-1"
                        title="الدخول بحساب المشترك لتقديم الدعم الفني"
                      >
                        <KeyRound className="w-3 h-3" /> انتحال
                      </button>
                      <button
                        onClick={() => handleKillSwitch(t.id, t.is_active)}
                        className={`p-1.5 rounded-lg border text-xs font-bold transition-colors ${
                          t.is_active
                            ? "border-red-200 text-red-600 hover:bg-red-50"
                            : "border-green-200 text-green-600 hover:bg-green-50"
                        }`}
                        title={t.is_active ? "تفعيل Kill Switch (إيقاف)" : "إلغاء التجميد"}
                      >
                        <ShieldAlert className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && filteredTenants.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={Building2}
                      title="لا يوجد مشتركون بعد"
                      description="أضف أول شركة مشتركة في المنصة، أو عدّل عوامل البحث والتصفية إذا كنت تتوقع نتائج."
                      actionLabel="إنشاء مشترك جديد"
                      onAction={() => setShowCreateModal(true)}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tenant Detail Drawer */}
      {selectedTenant && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-xl h-dvh shadow-2xl flex flex-col animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-black text-gray-900 truncate">{selectedTenant.name}</h2>
                <div className="text-xs text-gray-400 font-mono mt-0.5 truncate">
                  ID: #{selectedTenant.id} | {selectedTenant.subdomain}.muqtaren.com
                </div>
              </div>
              <button
                onClick={() => setSelectedTenant(null)}
                aria-label="إغلاق"
                className="size-10 flex items-center justify-center rounded-full hover:bg-gray-200 text-gray-500 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="flex border-b border-gray-200 px-4 sm:px-6 gap-4 text-xs font-bold overflow-x-auto hide-scrollbar">
              <button
                onClick={() => setDrawerTab("overview")}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  drawerTab === "overview" ? "border-primary text-primary" : "border-transparent text-gray-500"
                }`}
              >
                معلومات عامة
              </button>
              <button
                onClick={() => setDrawerTab("overrides")}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  drawerTab === "overrides" ? "border-primary text-primary" : "border-transparent text-gray-500"
                }`}
              >
                استثناءات الباقة ({overrides.length})
              </button>
              <button
                onClick={() => setDrawerTab("devices")}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  drawerTab === "devices" ? "border-primary text-primary" : "border-transparent text-gray-500"
                }`}
              >
                الأجهزة المرخصة ({devices.length})
              </button>
              <button
                onClick={() => setDrawerTab("domain")}
                className={`py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  drawerTab === "domain" ? "border-primary text-primary" : "border-transparent text-gray-500"
                }`}
              >
                الدومين المخصص
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-6 flex-1 overflow-y-auto space-y-6">
              {drawerLoading ? (
                <div className="text-center py-12 text-gray-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                  جاري تحميل التفاصيل...
                </div>
              ) : (
                <>
                  {/* Tab: Overview */}
                  {drawerTab === "overview" && (
                    <div className="space-y-4 text-sm">
                      <div className="bg-gray-50 p-4 rounded-xl space-y-2">
                        <div className="flex justify-between">
                          <span className="text-gray-500">حالة الاشتراك:</span>
                          <span className="font-bold text-gray-900">
                            {selectedTenant.is_active ? "نشط" : "موقوف"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">نوع الحساب:</span>
                          <span className="font-bold">
                            {selectedTenant.is_demo ? "تجريبي (Demo)" : "حساب رسمي"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">تاريخ انتهاء الاشتراك:</span>
                          <span className="font-mono text-gray-700">
                            {formatSubscriptionEnd(selectedTenant.subscription_expires_at)}
                          </span>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-gray-100 flex gap-3">
                        <button
                          onClick={() => handleStartImpersonation(selectedTenant.id)}
                          className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <KeyRound className="w-4 h-4" /> انتحال صفة المشترك والدخول
                        </button>
                        <button
                          onClick={() => handleKillSwitch(selectedTenant.id, selectedTenant.is_active)}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-colors ${
                            selectedTenant.is_active
                              ? "bg-red-50 text-red-600 hover:bg-red-100"
                              : "bg-green-50 text-green-600 hover:bg-green-100"
                          }`}
                        >
                          {selectedTenant.is_active ? "تجميد الحساب فورياً" : "إعادة التفعيل"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Tab: Overrides */}
                  {drawerTab === "overrides" && (
                    <div className="space-y-4">
                      {/* Add override box */}
                      <div className="bg-gray-50 p-4 rounded-xl space-y-3">
                        <h4 className="text-xs font-bold text-gray-700">إضافة استثناء جديد لهذا المستأجر:</h4>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={newOverride.key}
                            onChange={(e) => setNewOverride({ ...newOverride, key: e.target.value })}
                            className="px-3 py-2 border rounded-lg text-xs"
                          >
                            <option value="max_branches">عدد الفروع (max_branches)</option>
                            <option value="max_devices">عدد أجهزة الكاشير (max_devices)</option>
                            <option value="max_employees">عدد الموظفين (max_employees)</option>
                            <option value="whatsapp_enabled">تفعيل واتساب استثنائياً</option>
                            <option value="ai_enabled">تفعيل الذكاء الاصطناعي</option>
                          </select>
                          <input
                            type="text"
                            placeholder="القيمة (مثال: 10 أو true)"
                            value={newOverride.value}
                            onChange={(e) => setNewOverride({ ...newOverride, value: e.target.value })}
                            className="px-3 py-2 border rounded-lg text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          placeholder="سبب الاستثناء الإداري..."
                          value={newOverride.reason}
                          onChange={(e) => setNewOverride({ ...newOverride, reason: e.target.value })}
                          className="w-full px-3 py-2 border rounded-lg text-xs"
                        />
                        <button
                          onClick={handleAddOverride}
                          className="w-full bg-primary hover:bg-primary/90 text-white py-2 rounded-lg text-xs font-bold"
                        >
                          حفظ الاستثناء
                        </button>
                      </div>

                      {/* List */}
                      <div className="space-y-2">
                        {overrides.map((ov) => (
                          <div
                            key={ov.id}
                            className="p-3 border rounded-xl flex items-center justify-between text-xs bg-white"
                          >
                            <div>
                              <span className="font-mono font-bold text-gray-800">
                                {ov.limit_key || ov.key}
                              </span>
                              : <span className="font-bold text-primary">{String(ov.value)}</span>
                              {ov.reason && <div className="text-gray-400 text-[11px] mt-0.5">{ov.reason}</div>}
                            </div>
                            <button
                              onClick={() => handleDeleteOverride(ov.id)}
                              className="text-red-500 hover:text-red-700 p-1"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        {overrides.length === 0 && (
                          <div className="text-center py-6 text-gray-400 text-xs">
                            لا توجد أي استثناءات مخصصة، تطبق حدود باقة الاشتراك الأساسية.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tab: Devices */}
                  {drawerTab === "devices" && (
                    <div className="space-y-3">
                      {devices.map((dev) => (
                        <div
                          key={dev.id}
                          className="p-3 border rounded-xl flex items-center justify-between text-xs bg-white"
                        >
                          <div>
                            <div className="font-bold text-gray-900 flex items-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5 text-gray-500" />
                              {dev.device_name}
                            </div>
                            <div className="font-mono text-gray-400 text-[10px] truncate max-w-xs mt-0.5">
                              {dev.device_fingerprint}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {dev.is_revoked || dev.status === "revoked" ? (
                              <button
                                onClick={() => handleApproveDevice(dev.id)}
                                className="px-2.5 py-1 bg-green-50 text-green-700 rounded-lg font-bold"
                              >
                                إعادة الترخيص
                              </button>
                            ) : (
                              <button
                                onClick={() => handleRevokeDevice(dev.id)}
                                className="px-2.5 py-1 bg-red-50 text-red-700 rounded-lg font-bold"
                              >
                                سحب الترخيص (طرد)
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      {devices.length === 0 && (
                        <div className="text-center py-6 text-gray-400 text-xs">
                          لا توجد أجهزة كاشير مسجلة لهذا المستأجر حتى الآن.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab: Domain */}
                  {drawerTab === "domain" && (
                    <div className="space-y-4 text-xs">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">الدومين المخصص الخاص بالشركة:</label>
                        <input
                          type="text"
                          placeholder="مثال: pos.myrestaurant.com"
                          value={customDomainInput}
                          onChange={(e) => setCustomDomainInput(e.target.value)}
                          className="w-full px-3 py-2 border rounded-xl font-mono text-sm"
                        />
                      </div>
                      <div className="bg-blue-50 p-3 rounded-xl text-blue-800 text-[11px] leading-relaxed">
                        لإتمام الربط، يجب على المشترك توجيه سجل <strong>CNAME</strong> في لوحة تحكم نطاقه إلى:
                        <div className="font-mono font-bold mt-1">cname.muqtaren.com</div>
                      </div>
                      <button
                        onClick={handleVerifyCustomDomain}
                        disabled={domainVerifying}
                        className="w-full bg-primary hover:bg-primary/90 text-white py-2.5 rounded-xl font-bold transition-colors disabled:opacity-50"
                      >
                        {domainVerifying ? "جاري الفحص والتحقق..." : "حفظ والتحقق من CNAME الآن"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Tenant Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 mb-2">إنشاء وتجهيز شركة جديدة</h2>
            <p className="text-gray-500 text-xs mb-6">
              يتم إنشاء قاعدة البيانات المستقلة وتخصيص النطاق الفرعي ومستخدم المدير تلقائياً.
            </p>

            {/* Toggle demo vs standard */}
            <div className="flex bg-gray-100 p-1 rounded-xl mb-4 text-xs font-bold">
              <button
                type="button"
                onClick={() => setIsDemo(false)}
                className={`flex-1 py-2 rounded-lg transition-colors ${
                  !isDemo ? "bg-white text-gray-900 shadow-xs" : "text-gray-500"
                }`}
              >
                حساب رسمي مدفوع
              </button>
              <button
                type="button"
                onClick={() => setIsDemo(true)}
                className={`flex-1 py-2 rounded-lg transition-colors ${
                  isDemo ? "bg-purple-600 text-white shadow-xs" : "text-gray-500"
                }`}
              >
                حساب تجريبي مؤقت (Demo)
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">اسم الشركة / النشاط *</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: مطاعم البركة"
                  value={tenantForm.name}
                  onChange={(e) => setTenantForm({ ...tenantForm, name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl text-base sm:text-xs"
                />
              </div>

              {!isDemo && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">الدومين الفرعي (Subdomain)</label>
                  <div className="flex items-center" dir="ltr">
                    <input
                      type="text"
                      placeholder="albaraka"
                      value={tenantForm.subdomain}
                      onChange={(e) => setTenantForm({ ...tenantForm, subdomain: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 border rounded-l-xl font-mono text-left text-base sm:text-xs"
                    />
                    <span className="bg-gray-100 border border-l-0 px-3 py-2 rounded-r-xl text-gray-500 font-mono shrink-0">
                      .muqtaren.com
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-gray-700 mb-1">باقة الاشتراك</label>
                <select
                  value={tenantForm.plan_id}
                  onChange={(e) => setTenantForm({ ...tenantForm, plan_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl text-base sm:text-xs"
                >
                  <option value="">-- الباقة الافتراضية --</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.monthly_price}/شهر)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">اسم المالك / المدير *</label>
                  <input
                    type="text"
                    required={!isDemo}
                    placeholder="محمد أحمد"
                    value={tenantForm.owner_name}
                    onChange={(e) => setTenantForm({ ...tenantForm, owner_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">البريد الإلكتروني *</label>
                  <input
                    type="email"
                    dir="ltr"
                    required={!isDemo}
                    placeholder="owner@domain.com"
                    value={tenantForm.owner_email}
                    onChange={(e) => setTenantForm({ ...tenantForm, owner_email: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl font-mono text-base sm:text-xs"
                  />
                </div>
              </div>

              {!isDemo ? (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">كلمة المرور الابتدائية *</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={tenantForm.owner_password}
                    onChange={(e) => setTenantForm({ ...tenantForm, owner_password: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">مدة التجربة (أيام)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={tenantForm.demo_days}
                    onChange={(e) => setTenantForm({ ...tenantForm, demo_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold shadow-xs disabled:opacity-50"
                >
                  {createSubmitting ? "جاري الإنشاء والتجهيز..." : "إنشاء المشترك"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
