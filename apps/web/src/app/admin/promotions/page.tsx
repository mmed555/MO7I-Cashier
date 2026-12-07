"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Tag,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Percent,
  Gift,
  Boxes,
  Coins,
  Calendar,
  Sparkles,
  Edit2,
  Trash2,
  ToggleLeft,
  ToggleRight,
  ArrowRight,
  Clock,
  Info
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import type { Promotion, PromotionType } from "@mo7i/shared-types";
import { authFetch } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";

export default function PromotionsPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromotion, setEditingPromotion] = useState<Promotion | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Fields
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<PromotionType>("percentage");
  const [formMinSpend, setFormMinSpend] = useState("0");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [formPriority, setFormPriority] = useState("0");
  const [formDescription, setFormDescription] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);

  // Type specific fields
  const [formPctDiscount, setFormPctDiscount] = useState("10");
  const [formFixedDiscount, setFormFixedDiscount] = useState("50");
  const [formBogoBuyId, setFormBogoBuyId] = useState("1");
  const [formBogoBuyQty, setFormBogoBuyQty] = useState("2");
  const [formBogoGetId, setFormBogoGetId] = useState("1");
  const [formBogoGetQty, setFormBogoGetQty] = useState("1");
  const [formBogoPct, setFormBogoPct] = useState("100");
  const [formBundleIds, setFormBundleIds] = useState("1, 2");
  const [formBundlePrice, setFormBundlePrice] = useState("100");

  const fetchPromotions = async () => {
    setIsLoading(true);
    try {
      let url = `/api/promotions?per_page=100`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (typeFilter !== "all") url += `&type=${typeFilter}`;
      if (statusFilter !== "all") url += `&is_active=${statusFilter === "active" ? 1 : 0}`;

      const res = await authFetch(url);
      const data = await res.json();
      if (data.success && data.data) {
        setPromotions(data.data.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPromotions();
  }, [searchQuery, typeFilter, statusFilter]);

  const resetForm = () => {
    setFormName("");
    setFormType("percentage");
    setFormMinSpend("0");
    setFormStartDate("");
    setFormEndDate("");
    setFormPriority("0");
    setFormDescription("");
    setFormIsActive(true);
    setFormPctDiscount("10");
    setFormFixedDiscount("50");
    setFormBogoBuyId("1");
    setFormBogoBuyQty("2");
    setFormBogoGetId("1");
    setFormBogoGetQty("1");
    setFormBogoPct("100");
    setFormBundleIds("1, 2");
    setFormBundlePrice("100");
    setEditingPromotion(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (promo: Promotion) => {
    setEditingPromotion(promo);
    setFormName(promo.name);
    setFormType(promo.type);
    setFormMinSpend(promo.min_purchase_amount?.toString() || "0");
    setFormStartDate(promo.start_date ? promo.start_date.substring(0, 10) : "");
    setFormEndDate(promo.end_date ? promo.end_date.substring(0, 10) : "");
    setFormPriority(promo.priority?.toString() || "0");
    setFormDescription(promo.description || "");
    setFormIsActive(promo.is_active);

    const rules = promo.rules_payload || {};
    if (promo.type === "percentage") {
      setFormPctDiscount(rules.discount_percentage?.toString() || "10");
    } else if (promo.type === "fixed_amount") {
      setFormFixedDiscount(rules.discount_amount?.toString() || "50");
    } else if (promo.type === "bogo") {
      setFormBogoBuyId(rules.buy_product_id?.toString() || "1");
      setFormBogoBuyQty(rules.buy_quantity?.toString() || "2");
      setFormBogoGetId(rules.get_product_id?.toString() || "1");
      setFormBogoGetQty(rules.get_quantity?.toString() || "1");
      setFormBogoPct(rules.discount_percentage?.toString() || "100");
    } else if (promo.type === "bundle") {
      setFormBundleIds(rules.bundle_product_ids?.join(", ") || "1, 2");
      setFormBundlePrice(rules.bundle_price?.toString() || "100");
    }

    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      let rules_payload: any = {};
      if (formType === "percentage") {
        rules_payload = { discount_percentage: parseFloat(formPctDiscount) };
      } else if (formType === "fixed_amount") {
        rules_payload = { discount_amount: parseFloat(formFixedDiscount) };
      } else if (formType === "bogo") {
        rules_payload = {
          buy_product_id: parseInt(formBogoBuyId),
          buy_quantity: parseFloat(formBogoBuyQty),
          get_product_id: parseInt(formBogoGetId),
          get_quantity: parseFloat(formBogoGetQty),
          discount_percentage: parseFloat(formBogoPct),
        };
      } else if (formType === "bundle") {
        const ids = formBundleIds.split(",").map((s) => parseInt(s.trim())).filter((n) => !isNaN(n));
        rules_payload = {
          bundle_product_ids: ids,
          bundle_price: parseFloat(formBundlePrice),
        };
      }

      const payload = {
        name: formName,
        type: formType,
        rules_payload,
        min_purchase_amount: parseFloat(formMinSpend) || 0,
        start_date: formStartDate ? `${formStartDate} 00:00:00` : null,
        end_date: formEndDate ? `${formEndDate} 23:59:59` : null,
        priority: parseInt(formPriority) || 0,
        description: formDescription,
        is_active: formIsActive,
      };

      const url = editingPromotion
        ? `/api/promotions/${editingPromotion.id}`
        : "/api/promotions";

      const method = editingPromotion ? "PUT" : "POST";

      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setIsModalOpen(false);
        fetchPromotions();
      } else {
        alert(data.message || "حدث خطأ أثناء حفظ العرض الترويجي");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await authFetch(`/api/promotions/${id}/toggle`, { method: "POST" });
      fetchPromotions();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا العرض الترويجي؟")) return;
    try {
      await authFetch(`/api/promotions/${id}`, { method: "DELETE" });
      fetchPromotions();
    } catch (err) {
      console.error(err);
    }
  };

  // KPIs
  const totalCount = promotions.length;
  const activeCount = promotions.filter((p) => p.is_active).length;
  const percentageCount = promotions.filter((p) => p.type === "percentage").length;
  const bogoBundleCount = promotions.filter((p) => p.type === "bogo" || p.type === "bundle").length;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
            <Tag className="size-4" />
            <span>محرك العروض الترويجية والخصومات المتقدمة</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            العروض الترويجية والخصومات (Promotions)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            إدارة عروض الخصم المئوي والمبالغ الثابتة وباقات الشراء وعروض اشترِ واحصل على مجاناً (BOGO)
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/20 transition-all cursor-pointer"
        >
          <Plus className="size-4" />
          <span>إضافة عرض ترويجي جديد</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">إجمالي العروض</span>
            <Tag className="size-4 text-slate-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">مسجلة بالنظام</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#DCFCE7] bg-[#ECFDF5]/20 shadow-2xs">
          <div className="flex items-center justify-between text-[#0A3A2C] mb-2">
            <span className="text-xs font-semibold">العروض النشطة</span>
            <CheckCircle2 className="size-4 text-primary" />
          </div>
          <div className="text-2xl font-black text-[#0F4C3A]">{activeCount}</div>
          <div className="text-[11px] text-primary mt-1">تطبق تلقائياً على الكاشير</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-100 bg-blue-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-blue-700 mb-2">
            <span className="text-xs font-semibold">عروض الخصم المئوي</span>
            <Percent className="size-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-800">{percentageCount}</div>
          <div className="text-[11px] text-blue-600 mt-1">تخفيضات عامة أو محددة</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-purple-100 bg-purple-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-purple-700 mb-2">
            <span className="text-xs font-semibold">عروض BOGO والباقات</span>
            <Boxes className="size-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-purple-800">{bogoBundleCount}</div>
          <div className="text-[11px] text-purple-600 mt-1">باقات كومبو وشراء مركب</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="size-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث عن اسم العرض الترويجي..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-hidden"
          >
            <option value="all">كافة أنواع العروض</option>
            <option value="percentage">خصم نسبة مئوية (%)</option>
            <option value="fixed_amount">مبلغ خصم ثابت ({currencyCode})</option>
            <option value="bogo">اشترِ X واحصل على Y (BOGO)</option>
            <option value="bundle">باقة منتجات (Bundle Deal)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-hidden"
          >
            <option value="all">كافة الحالات</option>
            <option value="active">نشط فقط</option>
            <option value="inactive">معطل فقط</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : promotions.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="لا توجد عروض ترويجية"
            description="أنشئ عرضاً بخصم نسبة أو مبلغ وحدد شروط الصلاحية ليُطبَّق تلقائياً في نقطة البيع والمتجر."
            actionLabel="إنشاء عرض جديد"
            onAction={() => setIsModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4">اسم العرض</th>
                  <th className="py-3 px-4">نوع العرض</th>
                  <th className="py-3 px-4">تفاصيل الخصم والشروط</th>
                  <th className="py-3 px-4">الحد الأدنى للطلب</th>
                  <th className="py-3 px-4">صلاحية العرض</th>
                  <th className="py-3 px-4">الأولوية</th>
                  <th className="py-3 px-4 text-center">الحالة</th>
                  <th className="py-3 px-4 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {promotions.map((promo) => {
                  const rules = promo.rules_payload || {};
                  return (
                    <tr key={promo.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{promo.name}</div>
                        {promo.description && (
                          <div className="text-[11px] text-slate-400 line-clamp-1">{promo.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {promo.type === "percentage" && (
                          <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-blue-200/60">
                            <Percent className="size-3" /> نسبة مئوية
                          </span>
                        )}
                        {promo.type === "fixed_amount" && (
                          <span className="inline-flex items-center gap-1 bg-[#ECFDF5] text-[#0A3A2C] px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#BBF7D0]/60">
                            <Coins className="size-3" /> مبلغ ثابت
                          </span>
                        )}
                        {promo.type === "bogo" && (
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-amber-200/60">
                            <Gift className="size-3" /> BOGO (اشترِ واحصل)
                          </span>
                        )}
                        {promo.type === "bundle" && (
                          <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-purple-200/60">
                            <Boxes className="size-3" /> باقة ترويجية
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {promo.type === "percentage" && `خصم ${rules.discount_percentage || 0}%`}
                        {promo.type === "fixed_amount" && `خصم ${rules.discount_amount || 0} ${symbol}`}
                        {promo.type === "bogo" &&
                          `اشترِ ${rules.buy_quantity || 1} واحصل على ${rules.get_quantity || 1} بخصم ${rules.discount_percentage || 100}%`}
                        {promo.type === "bundle" && `سعر الباقة الإجمالي: ${rules.bundle_price || 0} ${symbol}`}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {Number(promo.min_purchase_amount) > 0 ? `${promo.min_purchase_amount} ${symbol}` : "لا يوجد حد أدنى"}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {promo.start_date || promo.end_date ? (
                          <div className="flex flex-col gap-0.5">
                            <span>من: {promo.start_date ? promo.start_date.substring(0, 10) : "فوري"}</span>
                            <span>إلى: {promo.end_date ? promo.end_date.substring(0, 10) : "مستمر"}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">مستمر بدون تاريخ انتهاء</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-center font-bold text-slate-600">
                        {promo.priority || 0}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleToggle(promo.id)}
                          className="cursor-pointer"
                          title="تغيير حالة التفعيل"
                        >
                          {promo.is_active ? (
                            <span className="inline-flex items-center gap-1 bg-[#DCFCE7] text-[#0F4C3A] px-2.5 py-1 rounded-full text-[10px] font-black">
                              <CheckCircle2 className="size-3" /> نشط
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-500 px-2.5 py-1 rounded-full text-[10px] font-black">
                              <XCircle className="size-3" /> معطل
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(promo)}
                            className="p-1.5 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-md transition-colors"
                            title="تعديل"
                          >
                            <Edit2 className="size-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(promo.id)}
                            className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                            title="حذف"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
              <h2 className="text-base font-black text-slate-900">
                {editingPromotion ? "تعديل العرض الترويجي" : "إنشاء عرض ترويجي جديد"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto flex-1 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم العرض الترويجي *</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: خصم نهاية الأسبوع 20%"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نوع العرض *</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as PromotionType)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                  >
                    <option value="percentage">خصم نسبة مئوية (%)</option>
                    <option value="fixed_amount">مبلغ خصم ثابت ({currencyCode})</option>
                    <option value="bogo">اشترِ X واحصل على Y (BOGO)</option>
                    <option value="bundle">باقة منتجات (Bundle Deal)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">الحد الأدنى لقيمة السلة ({currencyCode})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formMinSpend}
                    onChange={(e) => setFormMinSpend(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Dynamic Type Config */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <span className="font-bold text-slate-800 block text-xs">إعدادات تفاصيل وقواعد الخصم:</span>

                {formType === "percentage" && (
                  <div>
                    <label className="block text-slate-600 mb-1">نسبة الخصم (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="100"
                      required
                      value={formPctDiscount}
                      onChange={(e) => setFormPctDiscount(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                )}

                {formType === "fixed_amount" && (
                  <div>
                    <label className="block text-slate-600 mb-1">مبلغ الخصم النقدي ({currencyCode})</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={formFixedDiscount}
                      onChange={(e) => setFormFixedDiscount(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                )}

                {formType === "bogo" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">معرّف صنف الشراء (Buy Product ID)</label>
                      <input
                        type="number"
                        required
                        value={formBogoBuyId}
                        onChange={(e) => setFormBogoBuyId(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">الكمية المطلوب شراؤها</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formBogoBuyQty}
                        onChange={(e) => setFormBogoBuyQty(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">معرّف صنف الهدية (Get Product ID)</label>
                      <input
                        type="number"
                        required
                        value={formBogoGetId}
                        onChange={(e) => setFormBogoGetId(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">كمية الهدية أو الخصم</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formBogoGetQty}
                        onChange={(e) => setFormBogoGetQty(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                )}

                {formType === "bundle" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-slate-600 mb-1">معرفات أصناف الباقة (مفصولة بفواصل)</label>
                      <input
                        type="text"
                        placeholder="1, 2, 5"
                        required
                        value={formBundleIds}
                        onChange={(e) => setFormBundleIds(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">سعر الباقة الخاص ({currencyCode})</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={formBundlePrice}
                        onChange={(e) => setFormBundlePrice(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">تاريخ البدء</label>
                  <input
                    type="date"
                    dir="ltr"
                    lang="en"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-left font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    dir="ltr"
                    lang="en"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-left font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الأولوية (Priority)</label>
                  <input
                    type="number"
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    id="is_active_toggle"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    className="size-4 text-primary rounded"
                  />
                  <label htmlFor="is_active_toggle" className="font-bold text-slate-700">
                    تفعيل العرض الترويجي
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">وصف أو شروط إضافية</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="ملاحظات تظهر للمسؤولين..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-primary hover:bg-[#0A3A2C] text-white rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : editingPromotion ? "تحديث العرض" : "حفظ العرض"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
