"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  UserCheck,
  ArrowRight,
  User,
  Phone,
  CreditCard,
  Calendar,
  Percent,
  FileText,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Tag,
  Building,
  Users
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";

export default function EditCustomerPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id;
  const { currencyCode, symbol: currencySymbol } = useStoreCurrency();

  const [isLoading, setIsLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone1, setPhone1] = useState("");
  const [phone2, setPhone2] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [address, setAddress] = useState("");
  
  const [creditLimit, setCreditLimit] = useState("0");
  const [creditStatus, setCreditStatus] = useState("active");
  const [monthlyPaymentDay, setMonthlyPaymentDay] = useState<string>("1");
  const [discountPercentage, setDiscountPercentage] = useState("0");
  const [promoCode, setPromoCode] = useState("");
  const [parentId, setParentId] = useState<string>("");
  const [parentOptions, setParentOptions] = useState<any[]>([]);
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);

    // Fetch customer details
    fetch(`${API_BASE}/customers/${id}`, { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success" && data.data) {
          const c = data.data;
          setName(c.name || "");
          setPhone1(c.phone_1 || "");
          setPhone2(c.phone_2 || "");
          setNationalId(c.national_id || "");
          setAddress(c.address || "");
          setCreditLimit(String(c.credit_limit || 0));
          setCreditStatus(c.credit_status || "active");
          setMonthlyPaymentDay(String(c.monthly_payment_day || 1));
          setDiscountPercentage(String(c.discount_percentage || 0));
          setPromoCode(c.promo_code || "");
          setParentId(c.parent_id ? String(c.parent_id) : "");
          setNotes(c.notes || "");
        }
      })
      .catch(() => setErrorMsg("تعذر جلب بيانات العميل"))
      .finally(() => setIsLoading(false));

    // Fetch Parent options
    fetch(`${API_BASE}/customers?per_page=100`, { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          setParentOptions((data.data.data || []).filter((p: any) => String(p.id) !== String(id)));
        }
      })
      .catch(() => {});
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim() || !phone1.trim()) {
      setErrorMsg("يرجى إدخال اسم العميل ورقم الهاتف الأساسي");
      return;
    }

    if (currencyCode === "EGP" && nationalId && nationalId.length !== 14) {
      setErrorMsg("الرقم القومي يجب أن يتكون من 14 رقماً بالضبط");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name,
        phone_1: phone1,
        phone_2: phone2 || null,
        national_id: nationalId || null,
        address: address || null,
        credit_limit: parseFloat(creditLimit) || 0,
        credit_status: creditStatus,
        monthly_payment_day: monthlyPaymentDay ? parseInt(monthlyPaymentDay, 10) : null,
        discount_percentage: parseFloat(discountPercentage) || 0,
        promo_code: promoCode || null,
        parent_id: parentId ? parseInt(parentId, 10) : null,
        notes: notes || null,
      };

      const res = await fetch(`${API_BASE}/customers/${id}`, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.status === "success") {
        router.push("/admin/customers");
      } else {
        setErrorMsg(data.message || "حدث خطأ أثناء تحديث بيانات العميل");
      }
    } catch {
      setErrorMsg("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 pb-12 w-full">
        {/* Top Header Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-xl" />
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-72" />
            </div>
          </div>
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>

        {/* Form Body Skeleton */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          </div>
          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Skeleton className="h-10 w-28 rounded-xl" />
            <Skeleton className="h-10 w-36 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 w-full">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customers"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div className="w-11 h-11 bg-[#ECFDF5] border border-[#DCFCE7] rounded-xl flex items-center justify-center text-primary">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">تعديل بيانات العميل</h1>
            <p className="text-xs text-slate-500 mt-0.5">تحديث شروط الائتمان، أرقام الهواتف، والخصومات</p>
          </div>
        </div>

        <Link
          href={`/admin/customers/${id}/statement`}
          className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-border px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
        >
          <FileText className="w-4 h-4 text-primary" />
          <span>عرض كشف الحساب</span>
        </Link>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-border pb-3">
            <User className="w-4 h-4 text-primary" />
            البيانات الأساسية
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">اسم العميل بالكامل *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-medium focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                {currencyCode === "EGP" ? "الرقم القومي (14 رقم)" : "رقم الهوية / الإقامة"}
              </label>
              <input
                type="text"
                maxLength={currencyCode === "EGP" ? 14 : 30}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">رقم الهاتف الأساسي *</label>
              <input
                type="text"
                dir="ltr"
                required
                value={phone1}
                onChange={(e) => setPhone1(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono text-right focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">رقم هاتف إضافي</label>
              <input
                type="text"
                dir="ltr"
                value={phone2}
                onChange={(e) => setPhone2(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono text-right focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-slate-700">العنوان وتفاصيل التوصيل</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs focus:outline-hidden focus:border-primary"
              />
            </div>
          </div>
        </div>

        {/* Financials & Status */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-border pb-3">
            <CreditCard className="w-4 h-4 text-primary" />
            الائتمان وحالة الحساب ومواعيد السداد
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">سقف الائتمان الأقصى ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">حالة الجدارة الائتمانية</label>
              <select
                value={creditStatus}
                onChange={(e) => setCreditStatus(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
              >
                <option value="active">نشط / منتظم 🟢</option>
                <option value="overdue">متأخر عن السداد 🟡</option>
                <option value="blacklisted">محظور (قائمة سوداء) 🔴</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">يوم السداد الشهري (1 - 31)</label>
              <input
                type="number"
                min="1"
                max="31"
                value={monthlyPaymentDay}
                onChange={(e) => setMonthlyPaymentDay(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">نسبة الخصم بالكاشير (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={discountPercentage}
                onChange={(e) => setDiscountPercentage(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">كود الخصم المخصص (Promo Code)</label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs uppercase font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">الحساب الرئيسي (للأب/الشركة)</label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 focus:outline-hidden focus:border-primary"
              >
                <option value="">حساب مستقل</option>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-2">
          <label className="text-xs font-bold text-slate-700">ملاحظات إضافية</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full bg-slate-50 border border-border rounded-xl p-3 text-xs focus:outline-hidden focus:border-primary"
          />
        </div>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/admin/customers"
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-3 rounded-xl font-bold text-xs transition-colors"
          >
            إلغاء
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white px-8 py-3 rounded-xl font-bold text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                جاري التحديث...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                تحديث بيانات العميل
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
