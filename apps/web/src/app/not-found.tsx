import Link from "next/link";
import { ArrowRight, Home, ShoppingBag } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div dir="rtl" className="min-h-screen bg-[#f9fafb] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-gray-100 shadow-sm p-8 sm:p-12 text-center">
        <div className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-emerald-50 text-[#0F4C3A] text-sm font-black mb-5">
          404
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 mb-3">
          عذراً، الصفحة غير موجودة
        </h1>
        <p className="text-sm sm:text-base text-gray-600 leading-relaxed mb-8">
          الرابط الذي حاولت الوصول إليه غير متاح أو ربما تم نقله. يمكنك العودة إلى الصفحة الرئيسية أو تصفح المتجر.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0F4C3A] text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
          >
            <Home size={16} />
            <span>الصفحة الرئيسية</span>
          </Link>
          <Link
            href="/shop"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gray-100 text-gray-800 px-6 py-3 rounded-xl font-bold text-sm hover:bg-gray-200 transition-colors"
          >
            <ShoppingBag size={16} />
            <span>تصفح المتجر</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  );
}
