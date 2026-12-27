"use client";

import { Wallet as WalletIcon, Gift } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function WalletPage() {
  const { customer, formatPrice } = useStorefront();
  if (!customer) return null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">المحفظة ونقاط الولاء</h2>
        <p className="text-sm text-gray-500">
          ملخص رصيدك الحالي ونقاط المكافآت المسجلة على حسابك.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-gradient-to-br from-[#0F4C3A] to-[#0D3F31] rounded-3xl p-5 sm:p-7 text-white shadow-sm">
          <div className="flex items-center justify-between mb-5 sm:mb-6">
            <span className="text-white/90 text-sm font-medium">رصيد المحفظة المتاح</span>
            <WalletIcon size={22} className="text-white/90" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-black mb-1">{formatPrice(customer.walletBalance)}</h3>
          <p className="text-xs text-white/85">يُحدّث تلقائياً عند وجود مرتجعات أو رصيد مضاف</p>
        </div>

        <div className="bg-gradient-to-br from-amber-700 to-orange-700 rounded-3xl p-5 sm:p-7 text-white shadow-sm">
          <div className="flex items-center justify-between mb-5 sm:mb-6">
            <span className="text-white/95 text-sm font-medium">نقاط الولاء</span>
            <Gift size={22} className="text-white/95" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-black mb-1">{customer.loyaltyPoints} نقطة</h3>
          <p className="text-xs text-white/90">تُحتسب النقاط وفق سياسة برنامج الولاء الخاصة بالمتجر</p>
        </div>
      </div>

      <div className="border border-gray-100 rounded-2xl p-8 text-center text-sm text-gray-500">
        لا توجد حركات مالية مسجلة في المحفظة حتى الآن.
      </div>
    </div>
  );
}
