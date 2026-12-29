"use client";

import { useEffect, useState } from "react";
import { 
  CreditCard, 
  Plus, 
  Check, 
  X, 
  Edit, 
  Trash2, 
  RefreshCw, 
  Users, 
  Layers, 
  Smartphone,
  Bot,
  MessageCircle,
  Truck,
  Wrench,
  Gift,
  Building,
  Image as ImageIcon,
  Mic,
} from "lucide-react";
import { 
  superAdminApi, 
  type SubscriptionPlanRecord, 
  type CreatePlanDto,
  type PlanFeaturesMap
} from "@/lib/super-admin-api";

export default function PlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    name: string;
    slug: string;
    description: string;
    monthly_price: number;
    yearly_price: number;
    trial_days: number;
    max_employees: number;
    max_branches: number;
    max_devices: number;
    max_warehouses: number;
    max_invoices: number;
    features: PlanFeaturesMap;
  }>({
    name: "",
    slug: "",
    description: "",
    monthly_price: 29,
    yearly_price: 290,
    trial_days: 14,
    max_employees: 5,
    max_branches: 1,
    max_devices: 2,
    max_warehouses: 1,
    max_invoices: 1000,
    features: {
      whatsapp: false,
      whatsapp_monthly_messages: null,
      whatsapp_max_sessions: 1,
      ai: false,
      saqr_live_voice: false,
      saqr_live_voice_monthly_minutes: 0,
      nova_monthly_requests: null,
      kds: false,
      delivery: false,
      maintenance: false,
      loyalty: false,
      multi_warehouse: false,
      reports: true,
      image_search_monthly_requests: 30,
    },
  });

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.listPlans();
      setPlans(Array.isArray(res) ? res : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحميل الباقات" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const openCreateModal = () => {
    setEditingPlan(null);
    setFormData({
      name: "",
      slug: "",
      description: "",
      monthly_price: 29,
      yearly_price: 290,
      trial_days: 14,
      max_employees: 5,
      max_branches: 1,
      max_devices: 2,
      max_warehouses: 1,
      max_invoices: 1000,
      features: {
        whatsapp: false,
        whatsapp_monthly_messages: null,
        whatsapp_max_sessions: 1,
        ai: false,
        saqr_live_voice: false,
        saqr_live_voice_monthly_minutes: 0,
        nova_monthly_requests: null,
        kds: false,
        delivery: false,
        maintenance: false,
        loyalty: false,
        multi_warehouse: false,
        reports: true,
        image_search_monthly_requests: 30,
      },
    });
    setShowModal(true);
  };

  const openEditModal = (p: SubscriptionPlanRecord) => {
    setEditingPlan(p);
    setFormData({
      name: p.name,
      slug: p.slug || "",
      description: p.description || "",
      monthly_price: p.monthly_price,
      yearly_price: p.yearly_price || p.monthly_price * 10,
      trial_days: p.trial_days || 14,
      max_employees: p.max_employees,
      max_branches: p.max_branches,
      max_devices: p.max_devices || 2,
      max_warehouses: p.max_warehouses || 1,
      max_invoices: p.max_invoices || 0,
      features: {
        ...(p.features_json ?? {}),
        whatsapp: !!p.features_json?.whatsapp,
        whatsapp_monthly_messages:
          p.features_json?.whatsapp_monthly_messages === undefined
            ? null
            : p.features_json.whatsapp_monthly_messages,
        whatsapp_max_sessions:
          p.features_json?.whatsapp_max_sessions === undefined
            ? 1
            : p.features_json.whatsapp_max_sessions,
        ai: !!p.features_json?.ai,
        saqr_live_voice: !!p.features_json?.saqr_live_voice,
        saqr_live_voice_monthly_minutes:
          p.features_json?.saqr_live_voice_monthly_minutes === undefined
            ? (p.features_json?.saqr_live_voice ? 30 : 0)
            : p.features_json.saqr_live_voice_monthly_minutes,
        nova_monthly_requests:
          p.features_json?.nova_monthly_requests === undefined
            ? null
            : p.features_json.nova_monthly_requests,
        kds: !!p.features_json?.kds,
        delivery: !!p.features_json?.delivery,
        maintenance: !!p.features_json?.maintenance,
        loyalty: !!p.features_json?.loyalty,
        multi_warehouse: !!p.features_json?.multi_warehouse,
        reports: p.features_json?.reports !== false,
        image_search_monthly_requests:
          p.features_json?.image_search_monthly_requests === undefined
            ? 30
            : p.features_json.image_search_monthly_requests,
      },
    });
    setShowModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    setSubmitting(true);
    try {
      const payload: CreatePlanDto = {
        name: formData.name,
        slug: formData.slug || formData.name.toLowerCase().replace(/\s+/g, "-"),
        description: formData.description || undefined,
        monthly_price: Number(formData.monthly_price),
        yearly_price: Number(formData.yearly_price),
        trial_days: Number(formData.trial_days),
        max_employees: Number(formData.max_employees),
        max_branches: Number(formData.max_branches),
        max_devices: Number(formData.max_devices),
        max_warehouses: Number(formData.max_warehouses),
        max_invoices: Number(formData.max_invoices) || null,
        features_json: formData.features,
      };

      if (editingPlan) {
        await superAdminApi.updatePlan(editingPlan.id, payload);
        setToast({ type: "success", message: "تم تحديث الباقة بنجاح!" });
      } else {
        await superAdminApi.createPlan(payload);
        setToast({ type: "success", message: "تم إنشاء الباقة الجديدة بنجاح!" });
      }

      setShowModal(false);
      loadPlans();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل حفظ الباقة" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePlan = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه الباقة؟ قد يؤثر ذلك على المشتركين المرتبطين بها.")) return;
    try {
      await superAdminApi.deletePlan(id);
      setToast({ type: "success", message: "تم حذف الباقة بنجاح" });
      loadPlans();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل حذف الباقة" });
    }
  };

  const toggleFeature = (key: string) => {
    setFormData({
      ...formData,
      features: {
        ...formData.features,
        [key]: !formData.features[key],
      },
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-gray-900 flex items-center gap-3">
            <CreditCard className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            منشئ الباقات والأسعار (Plan Builder)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            التحكم بحدود الفروع، أجهزة الكاشير، الموظفين، وتفعيل ميزات الـ ERP لكل باقة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={loadPlans}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            إنشاء باقة جديدة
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

      {/* Plans Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col hover:border-primary/40 transition-all"
          >
            {/* Header */}
            <div className="p-6 border-b border-gray-100 bg-gray-50/50">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xl font-black text-gray-900">{plan.name}</h3>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">{plan.slug}</p>
                </div>
                <div className="text-left">
                  <div className="text-3xl font-black text-primary">${plan.monthly_price}</div>
                  <div className="text-[11px] text-gray-400 font-bold">/ شهرياً</div>
                </div>
              </div>
              {plan.description && (
                <p className="text-xs text-gray-500 mt-3 line-clamp-2">{plan.description}</p>
              )}
            </div>

            {/* Limits & Features */}
            <div className="p-6 flex-1 space-y-4 text-xs">
              <div className="space-y-2 border-b border-gray-100 pb-4">
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Building className="w-3.5 h-3.5" /> الفروع المسموحة:
                  </span>
                  <span className="font-bold">{plan.max_branches}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Smartphone className="w-3.5 h-3.5" /> أجهزة الكاشير:
                  </span>
                  <span className="font-bold">{plan.max_devices || 2}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Users className="w-3.5 h-3.5" /> عدد الموظفين:
                  </span>
                  <span className="font-bold">{plan.max_employees}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Layers className="w-3.5 h-3.5" /> المستودعات:
                  </span>
                  <span className="font-bold">{plan.max_warehouses || 1}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <ImageIcon className="w-3.5 h-3.5" /> بحث صور الويب / شهر:
                  </span>
                  <span className="font-bold">
                    {plan.features_json?.image_search_monthly_requests == null
                      ? "غير محدود"
                      : Number(plan.features_json.image_search_monthly_requests)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Bot className="w-3.5 h-3.5" /> طلبات صقر AI / شهر:
                  </span>
                  <span className="font-bold">
                    {!plan.features_json?.ai
                      ? "معطّل"
                      : plan.features_json?.nova_monthly_requests == null
                        ? "غير محدود"
                        : Number(plan.features_json.nova_monthly_requests)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span className="flex items-center gap-1.5 text-gray-500">
                    <Mic className="w-3.5 h-3.5 text-[#0F4C3A]" /> صوت صقر الحي / شهر:
                  </span>
                  <span className="font-bold text-[#0F4C3A]">
                    {!plan.features_json?.saqr_live_voice
                      ? "غير مفعّل"
                      : plan.features_json?.saqr_live_voice_monthly_minutes == null
                        ? "غير محدود"
                        : `${Number(plan.features_json.saqr_live_voice_monthly_minutes)} دقيقة`}
                  </span>
                </div>
              </div>

              {/* ERP Feature Toggles */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.whatsapp ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.whatsapp ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  واتساب ذكي
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.ai ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.ai ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  مساعد صقر AI
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.saqr_live_voice ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.saqr_live_voice ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  صوت صقر الحي 3D
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.kds ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.kds ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  شاشات المطبخ (KDS)
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.delivery ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.delivery ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  إدارة الدليفري
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.maintenance ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.maintenance ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  الصيانة والضمان
                </div>

                <div
                  className={`flex items-center gap-1.5 ${
                    plan.features_json?.loyalty ? "text-green-700 font-bold" : "text-gray-400 line-through"
                  }`}
                >
                  {plan.features_json?.loyalty ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  برنامج الولاء
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="p-4 bg-gray-50/70 border-t border-gray-100 flex items-center gap-2">
              <button
                onClick={() => openEditModal(plan)}
                className="flex-1 border border-gray-200 hover:bg-white text-gray-700 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <Edit className="w-3.5 h-3.5" /> تعديل الباقة
              </button>
              <button
                onClick={() => handleDeletePlan(plan.id)}
                className="p-2 border border-red-200 hover:bg-red-50 text-red-600 rounded-xl transition-colors"
                title="حذف الباقة"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {plans.length === 0 && !loading && (
          <div className="col-span-3 text-center p-12 border-2 border-dashed border-gray-200 rounded-2xl text-gray-400">
            لا توجد باقات مسجلة حالياً. اضغط "إنشاء باقة جديدة" لإعداد خطط الأسعار.
          </div>
        )}
      </div>

      {/* Plan Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-8 shadow-2xl border border-gray-100 max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 mb-2">
              {editingPlan ? "تعديل خطة الاشتراك" : "إنشاء باقة جديدة"}
            </h2>
            <p className="text-gray-500 text-xs mb-6">
              حدد التسعير الشهري والسنوي وحدود الموارد والميزات المتاحة لمشتركي هذه الباقة.
            </p>

            <form onSubmit={handleSavePlan} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">اسم الباقة *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: الباقة الاحترافية"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">المعرف البرمجي (Slug)</label>
                  <input
                    type="text"
                    placeholder="pro-plan"
                    value={formData.slug}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl font-mono text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">السعر الشهري ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.monthly_price}
                    onChange={(e) => setFormData({ ...formData, monthly_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">السعر السنوي ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.yearly_price}
                    onChange={(e) => setFormData({ ...formData, yearly_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">أيام التجربة (Trial)</label>
                  <input
                    type="number"
                    value={formData.trial_days}
                    onChange={(e) => setFormData({ ...formData, trial_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>

              {/* Resource Limits */}
              <div className="bg-gray-50 p-4 rounded-2xl space-y-3">
                <span className="font-bold text-gray-800 block text-xs">حدود الموارد والذكاء الاصطناعي المسموحة:</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-600 mb-1">أقصى عدد فروع</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_branches}
                      onChange={(e) => setFormData({ ...formData, max_branches: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">أقصى عدد أجهزة كاشير</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_devices}
                      onChange={(e) => setFormData({ ...formData, max_devices: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">أقصى عدد موظفين</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_employees}
                      onChange={(e) => setFormData({ ...formData, max_employees: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">أقصى عدد مستودعات</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.max_warehouses}
                      onChange={(e) => setFormData({ ...formData, max_warehouses: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">
                      حد دقائق الصوت الحي لصقر شهرياً (فارغ = غير محدود)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="مثال: 30 أو 300 دقيقة"
                      value={
                        formData.features.saqr_live_voice_monthly_minutes == null
                          ? ""
                          : String(formData.features.saqr_live_voice_monthly_minutes)
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        setFormData({
                          ...formData,
                          features: {
                            ...formData.features,
                            saqr_live_voice_monthly_minutes:
                              raw === "" ? null : Math.max(0, Number(raw)),
                          },
                        });
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">
                      حد طلبات دردشة صقر AI شهرياً (فارغ = غير محدود)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="مثال: 1000 طلب"
                      value={
                        formData.features.nova_monthly_requests == null
                          ? ""
                          : String(formData.features.nova_monthly_requests)
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        setFormData({
                          ...formData,
                          features: {
                            ...formData.features,
                            nova_monthly_requests:
                              raw === "" ? null : Math.max(0, Number(raw)),
                          },
                        });
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-gray-600 mb-1">
                      حصة بحث صور المنتجات بالويب شهرياً (اتركه فارغاً ليكون غير محدود)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="غير محدود (مثال: 30 أو 200 أو 1000)"
                      value={
                        formData.features.image_search_monthly_requests == null
                          ? ""
                          : String(formData.features.image_search_monthly_requests)
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        setFormData({
                          ...formData,
                          features: {
                            ...formData.features,
                            image_search_monthly_requests:
                              raw === "" ? null : Math.max(0, Number(raw)),
                          },
                        });
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* WhatsApp Quota Controls */}
              <div className="bg-emerald-50/60 border border-emerald-100 p-4 rounded-2xl space-y-3">
                <span className="font-bold text-emerald-900 block text-xs">
                  حصص وحدود الواتساب (WhatsApp Quotas):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      حد الرسائل الشهرية (اتركه فارغاً = غير محدود)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="مثال: 500 أو 2000 أو فارغ"
                      value={
                        formData.features.whatsapp_monthly_messages == null
                          ? ""
                          : String(formData.features.whatsapp_monthly_messages)
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        setFormData({
                          ...formData,
                          features: {
                            ...formData.features,
                            whatsapp_monthly_messages:
                              raw === "" ? null : Math.max(0, Number(raw)),
                          },
                        });
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      الحد الأقصى للجلسات (اتركه فارغاً = غير محدود)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="مثال: 1 أو 3"
                      value={
                        formData.features.whatsapp_max_sessions == null
                          ? ""
                          : String(formData.features.whatsapp_max_sessions)
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        setFormData({
                          ...formData,
                          features: {
                            ...formData.features,
                            whatsapp_max_sessions:
                              raw === "" ? null : Math.max(0, Number(raw)),
                          },
                        });
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* ERP Feature Flags */}
              <div className="bg-gray-50 p-4 rounded-2xl space-y-2">
                <span className="font-bold text-gray-800 block text-xs mb-2">تفعيل ميزات المنظومة (Feature Flags):</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "whatsapp", label: "واتساب ذكي وحملات" },
                    { key: "ai", label: "مساعد صقر الذكي (AI)" },
                    { key: "saqr_live_voice", label: "الصوت الحي لصقر 3D (مكالمات)" },
                    { key: "kds", label: "شاشات المطابخ KDS" },
                    { key: "delivery", label: "مناديب التوصيل والدليفري" },
                    { key: "maintenance", label: "أوامر الصيانة والضمان" },
                    { key: "loyalty", label: "نقاط الولاء والعروض" },
                    { key: "multi_warehouse", label: "المخازن المتعددة" },
                    { key: "reports", label: "التقارير المتقدمة والتصدير" },
                  ].map((feat) => (
                    <label
                      key={feat.key}
                      className="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 cursor-pointer hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={!!formData.features[feat.key]}
                        onChange={() => toggleFeature(feat.key)}
                        className="rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-gray-700">{feat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold shadow-xs disabled:opacity-50"
                >
                  {submitting ? "جاري الحفظ..." : "حفظ الباقة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
