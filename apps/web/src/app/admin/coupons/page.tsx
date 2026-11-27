"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Ticket,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Percent,
  DollarSign,
  Calendar,
  Sparkles,
  Edit2,
  Trash2,
  Copy,
  Clock,
  Layers,
  Check,
  AlertTriangle
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import type { Coupon, CouponDiscountType } from "@mo7i/shared-types";
import { useStoreCurrency } from "@/lib/store-currency";

export default function CouponsPage() {
  const { currencyCode, symbol } = useStoreCurrency();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Form Fields
  const [formCode, setFormCode] = useState("");
  const [formDiscountType, setFormDiscountType] = useState<CouponDiscountType>("percentage");
  const [formDiscountValue, setFormDiscountValue] = useState("10");
  const [formMinSpend, setFormMinSpend] = useState("0");
  const [formMaxDiscount, setFormMaxDiscount] = useState("");
  const [formUsageLimit, setFormUsageLimit] = useState("");
  const [formExpiresAt, setFormExpiresAt] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formNotes, setFormNotes] = useState("");

  const fetchCoupons = async () => {
    setIsLoading(true);
    try {
      let url = `http://127.0.0.1:8001/api/coupons?per_page=100`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (typeFilter !== "all") url += `&discount_type=${typeFilter}`;
      if (statusFilter !== "all") url += `&is_active=${statusFilter === "active" ? 1 : 0}`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.success && data.data) {
        setCoupons(data.data.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, [searchQuery, typeFilter, statusFilter]);

  const generateRandomCode = () => {
    const prefixes = ["SAVE", "OFF", "VIP", "DEAL", "SUMMER", "WIN"];
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const num = Math.floor(10 + Math.random() * 90);
    setFormCode(`${prefix}${num}`);
  };

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const resetForm = () => {
    setFormCode("");
    setFormDiscountType("percentage");
    setFormDiscountValue("10");
    setFormMinSpend("0");
    setFormMaxDiscount("");
    setFormUsageLimit("");
    setFormExpiresAt("");
    setFormIsActive(true);
    setFormNotes("");
    setEditingCoupon(null);
  };

  const openCreateModal = () => {
    resetForm();
    generateRandomCode();
    setIsModalOpen(true);
  };

  const openEditModal = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setFormCode(coupon.code);
    setFormDiscountType(coupon.discount_type);
    setFormDiscountValue(coupon.discount_value?.toString() || "10");
    setFormMinSpend(coupon.min_spend?.toString() || "0");
    setFormMaxDiscount(coupon.max_discount?.toString() || "");
    setFormUsageLimit(coupon.usage_limit?.toString() || "");
    setFormExpiresAt(coupon.expires_at ? coupon.expires_at.substring(0, 10) : "");
    setFormIsActive(coupon.is_active);
    setFormNotes(coupon.notes || "");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        code: formCode.toUpperCase().trim(),
        discount_type: formDiscountType,
        discount_value: parseFloat(formDiscountValue) || 0,
        min_spend: parseFloat(formMinSpend) || 0,
        max_discount: formMaxDiscount ? parseFloat(formMaxDiscount) : null,
        usage_limit: formUsageLimit ? parseInt(formUsageLimit) : null,
        expires_at: formExpiresAt ? `${formExpiresAt} 23:59:59` : null,
        is_active: formIsActive,
        notes: formNotes,
      };

      const url = editingCoupon
        ? `http://127.0.0.1:8001/api/coupons/${editingCoupon.id}`
        : "http://127.0.0.1:8001/api/coupons";

      const method = editingCoupon ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setIsModalOpen(false);
        fetchCoupons();
      } else {
        alert(data.message || "حدث خطأ أثناء حفظ الكوبون");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا الكوبون؟")) return;
    try {
      await fetch(`http://127.0.0.1:8001/api/coupons/${id}`, { method: "DELETE" });
      fetchCoupons();
    } catch (err) {
      console.error(err);
    }
  };

  // KPIs
  const totalCount = coupons.length;
  const activeCount = coupons.filter((c) => c.is_active).length;
  const totalUses = coupons.reduce((sum, c) => sum + (c.times_used || 0), 0);
  const percentageCount = coupons.filter((c) => c.discount_type === "percentage").length;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 mb-1">
            <Ticket className="size-4" />
            <span>نظام قسائم وأكواد الخصم الترويجية</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            كوبونات الخصم (Discount Coupons)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            إنشاء وإدارة أكواد الكوبونات، تحديد سقف الخصم، حدود الاستخدام، وتاريخ الصلاحية
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
        >
          <Plus className="size-4" />
          <span>إنشاء كوبون جديد</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold">إجمالي الكوبونات</span>
            <Ticket className="size-4 text-slate-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">كود مسجل</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-100 bg-emerald-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-xs font-semibold">الكوبونات النشطة</span>
            <CheckCircle2 className="size-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-800">{activeCount}</div>
          <div className="text-[11px] text-emerald-600 mt-1">جاهزة للاستخدام في نقاط البيع</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-100 bg-blue-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-blue-700 mb-2">
            <span className="text-xs font-semibold">مرات الاستخدام الفعلية</span>
            <Sparkles className="size-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-800">{totalUses}</div>
          <div className="text-[11px] text-blue-600 mt-1">عملية شراء استعملت كوبون</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-amber-100 bg-amber-50/20 shadow-2xs">
          <div className="flex items-center justify-between text-amber-700 mb-2">
            <span className="text-xs font-semibold">كوبونات النسبة المئوية</span>
            <Percent className="size-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-800">{percentageCount}</div>
          <div className="text-[11px] text-amber-600 mt-1">مقابل {totalCount - percentageCount} مبلغ ثابت</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="size-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث بكود الكوبون..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 uppercase"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-hidden"
          >
            <option value="all">كافة أنواع الخصم</option>
            <option value="percentage">نسبة مئوية (%)</option>
            <option value="fixed">مبلغ ثابت ({currencyCode})</option>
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
        ) : coupons.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="لا توجد كوبونات خصم"
            description="أنشئ كود كوبون بقيمة أو نسبة وحدد حد الاستخدام وتاريخ الانتهاء لمشاركته مع العملاء."
            actionLabel="إنشاء كوبون"
            onAction={() => setIsModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4">كود الكوبون</th>
                  <th className="py-3 px-4">نوع وقيمة الخصم</th>
                  <th className="py-3 px-4">الحد الأدنى للإنفاق</th>
                  <th className="py-3 px-4">الحد الأقصى للخصم</th>
                  <th className="py-3 px-4">معدل الاستخدام</th>
                  <th className="py-3 px-4">تاريخ الانتهاء</th>
                  <th className="py-3 px-4 text-center">الحالة</th>
                  <th className="py-3 px-4 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {coupons.map((coupon) => {
                  const isExpired = coupon.expires_at && new Date(coupon.expires_at) < new Date();
                  const isLimitReached = coupon.usage_limit && coupon.times_used >= coupon.usage_limit;

                  return (
                    <tr key={coupon.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-sm px-2.5 py-1 bg-slate-100 text-slate-900 rounded-lg border border-slate-200 tracking-wider">
                            {coupon.code}
                          </span>
                          <button
                            onClick={() => copyToClipboard(coupon.code)}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                            title="نسخ الكود"
                          >
                            {copiedCode === coupon.code ? (
                              <Check className="size-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </button>
                        </div>
                        {coupon.notes && (
                          <div className="text-[11px] text-slate-400 mt-1 line-clamp-1">{coupon.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {coupon.discount_type === "percentage" ? (
                          <span className="font-bold text-blue-700">
                            {coupon.discount_value}% خصم
                          </span>
                        ) : (
                          <span className="font-bold text-emerald-700">
                            {coupon.discount_value} {symbol} خصم
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {Number(coupon.min_spend) > 0 ? `${coupon.min_spend} ${symbol}` : "بدون حد"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {coupon.max_discount ? `${coupon.max_discount} ${symbol}` : "غير محدود"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span>{coupon.times_used} استخدام</span>
                            <span className="text-slate-400">
                              {coupon.usage_limit ? `من ${coupon.usage_limit}` : "لا نهائي"}
                            </span>
                          </div>
                          {coupon.usage_limit && (
                            <div className="w-24 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  coupon.times_used >= coupon.usage_limit ? "bg-rose-500" : "bg-emerald-500"
                                }`}
                                style={{
                                  width: `${Math.min(100, (coupon.times_used / coupon.usage_limit) * 100)}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {coupon.expires_at ? (
                          <span className={isExpired ? "text-rose-600 font-bold" : ""}>
                            {coupon.expires_at.substring(0, 10)}
                            {isExpired && " (منتهي)"}
                          </span>
                        ) : (
                          <span className="text-slate-400">مفتوح الصلاحية</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {coupon.is_active && !isExpired && !isLimitReached ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                            <CheckCircle2 className="size-3" /> نشط
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                            <XCircle className="size-3" />
                            {isExpired ? "منتهي" : isLimitReached ? "اكتمل" : "معطل"}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(coupon)}
                            className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-slate-100 rounded-md transition-colors"
                            title="تعديل"
                          >
                            <Edit2 className="size-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(coupon.id)}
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

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
              <h2 className="text-base font-black text-slate-900">
                {editingCoupon ? "تعديل بيانات الكوبون" : "إنشاء كوبون خصم جديد"}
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
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">كود الكوبون (Alphanumeric) *</label>
                  {!editingCoupon && (
                    <button
                      type="button"
                      onClick={generateRandomCode}
                      className="text-[11px] text-emerald-600 hover:underline font-bold"
                    >
                      توليد كود تلقائي
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  placeholder="مثال: SAVE20"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold tracking-wider uppercase focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نوع الخصم *</label>
                  <select
                    value={formDiscountType}
                    onChange={(e) => setFormDiscountType(e.target.value as CouponDiscountType)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                  >
                    <option value="percentage">نسبة مئوية (%)</option>
                    <option value="fixed">مبلغ ثابت ({currencyCode})</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">قيمة الخصم *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formDiscountValue}
                    onChange={(e) => setFormDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الحد الأدنى للإنفاق ({currencyCode})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formMinSpend}
                    onChange={(e) => setFormMinSpend(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">أقصى حد للخصم ({currencyCode} - للمئوية)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="غير محدد"
                    value={formMaxDiscount}
                    onChange={(e) => setFormMaxDiscount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">حد أقصى لمرات الاستخدام</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="غير محدود"
                    value={formUsageLimit}
                    onChange={(e) => setFormUsageLimit(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={formExpiresAt}
                    onChange={(e) => setFormExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ملاحظات داخلية</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="حملة تسويق أو مناسبة خاصة..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="coupon_active"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="size-4 text-emerald-600 rounded"
                />
                <label htmlFor="coupon_active" className="font-bold text-slate-700">
                  تفعيل الكوبون حالياً
                </label>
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
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "جاري الحفظ..." : editingCoupon ? "تحديث الكوبون" : "حفظ الكوبون"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
