"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserPlus,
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
  Users,
  Image as ImageIcon
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency } from "@/lib/store-currency";

export default function NewCustomerPage() {
  const router = useRouter();
  const { currencyCode, symbol: currencySymbol } = useStoreCurrency();

  // Form State
  const [name, setName] = useState("");
  const [phone1, setPhone1] = useState("");
  const [phone2, setPhone2] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [address, setAddress] = useState("");
  
  // Accounting & Balances
  const [openingBalance, setOpeningBalance] = useState("0");
  const [balanceType, setBalanceType] = useState<"debit" | "credit">("debit");
  const [creditLimit, setCreditLimit] = useState("0");
  const [monthlyPaymentDay, setMonthlyPaymentDay] = useState<string>("1");
  
  // Discounts & Promo
  const [discountPercentage, setDiscountPercentage] = useState("0");
  const [promoCode, setPromoCode] = useState("");

  // Family / Parent Account
  const [parentId, setParentId] = useState<string>("");
  const [parentOptions, setParentOptions] = useState<any[]>([]);

  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Fetch Potential Parent Customers
  useEffect(() => {
    fetch(`${API_BASE}/customers?per_page=100`, { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          setParentOptions(data.data.data || []);
        }
      })
      .catch(() => {});
  }, []);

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
        opening_balance: parseFloat(openingBalance) || 0,
        balance_type: balanceType,
        credit_limit: parseFloat(creditLimit) || 0,
        monthly_payment_day: monthlyPaymentDay ? parseInt(monthlyPaymentDay, 10) : null,
        discount_percentage: parseFloat(discountPercentage) || 0,
        promo_code: promoCode || null,
        parent_id: parentId ? parseInt(parentId, 10) : null,
        notes: notes || null,
      };

      const res = await fetch(`${API_BASE}/customers`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.status === "success") {
        router.push("/admin/customers");
      } else {
        setErrorMsg(data.message || "حدث خطأ أثناء حفظ بيانات العميل");
      }
    } catch {
      setErrorMsg("تعذر الاتصال بالخادم");
    } finally {
      setIsSubmitting(false);
    }
  };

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
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">إضافة عميل جديد</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              تسجيل بيانات العميل الشخصية، شروط الائتمان، والأرصدة الافتتاحية
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Basic & Personal Info */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-border pb-3">
            <User className="w-4 h-4 text-primary" />
            البيانات الشخصية وبيانات الاتصال
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">اسم العميل بالكامل *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="الاسم التجاري أو الشخصي..."
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-medium focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* National ID */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                {currencyCode === "EGP" ? "الرقم القومي (14 رقم - اختياري)" : "رقم الهوية / الإقامة (اختياري)"}
              </label>
              <input
                type="text"
                maxLength={currencyCode === "EGP" ? 14 : 30}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder={currencyCode === "EGP" ? "14 رقماً (اختياري)" : "رقم الهوية الوطنية (اختياري)"}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Phone 1 */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">رقم الهاتف الأساسي (واتساب) *</label>
              <input
                type="text"
                dir="ltr"
                required
                value={phone1}
                onChange={(e) => setPhone1(e.target.value)}
                placeholder="رقم الهاتف الأساسي"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono text-right focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Phone 2 */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">رقم هاتف إضافي (اختياري)</label>
              <input
                type="text"
                dir="ltr"
                value={phone2}
                onChange={(e) => setPhone2(e.target.value)}
                placeholder="رقم هاتف إضافي"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-mono text-right focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Address */}
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-slate-700">العنوان وتفاصيل التوصيل</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="المنطقة، الشارع، رقم العمارة، الشقة..."
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs focus:outline-hidden focus:border-primary"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Financials, Credit Limit & Monthly Day */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-border pb-3">
            <CreditCard className="w-4 h-4 text-primary" />
            الحساب المالي والائتمان ومواعيد السداد
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Opening Balance */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">الرصيد الافتتاحي ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Balance Type */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">نوع الرصيد الافتتاحي</label>
              <select
                value={balanceType}
                onChange={(e) => setBalanceType(e.target.value as "debit" | "credit")}
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 focus:outline-hidden focus:border-primary"
              >
                <option value="debit">مدين (مديونية مستحقة على العميل)</option>
                <option value="credit">دائن (دفعة مقدمة لصالح العميل)</option>
              </select>
            </div>

            {/* Credit Limit */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                سقف الائتمان الأقصى ({currencySymbol}) (0 = غير محدد)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="3000.00"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Monthly Payment Day */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">يوم السداد الشهري (1 - 31)</label>
              <input
                type="number"
                min="1"
                max="31"
                value={monthlyPaymentDay}
                onChange={(e) => setMonthlyPaymentDay(e.target.value)}
                placeholder="1"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Discount % */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">نسبة الخصم الدائم في الكاشير (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={discountPercentage}
                onChange={(e) => setDiscountPercentage(e.target.value)}
                placeholder="0"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs font-bold font-mono focus:outline-hidden focus:border-primary"
              />
            </div>

            {/* Promo Code */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">كود الخصم المخصص (Promo Code)</label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="VIP10"
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs uppercase font-mono focus:outline-hidden focus:border-primary"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Family / Corporate Linked Accounts */}
        <div className="bg-white p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-border pb-3">
            <Users className="w-4 h-4 text-primary" />
            الحسابات العائلية والمشتركة (دفتر ديون العائلة)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                ربط بحساب رئيسي (حساب الأب أو الشركة)
              </label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 focus:outline-hidden focus:border-primary"
              >
                <option value="">حساب مستقل (ليس تابعاً لأحد)</option>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">ملاحظات إضافية عن العميل</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="صلة القرابة، شروط خاصة، ملاحظات تسليم..."
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-2.5 text-xs focus:outline-hidden focus:border-primary"
              />
            </div>
          </div>
        </div>

        {/* Form Actions */}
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
                جاري الحفظ...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                حفظ العميل الجديد
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
