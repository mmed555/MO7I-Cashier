import { Package, Wallet, Star, ShoppingBag } from "lucide-react";

export default function DashboardOverview() {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">مرحباً بعودتك، أحمد! 👋</h2>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-50 text-blue-500 rounded-xl flex items-center justify-center">
            <Package size={28} />
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">الطلبات المفتوحة</p>
            <p className="text-2xl font-bold text-gray-900">2</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-14 h-14 bg-green-50 text-green-500 rounded-xl flex items-center justify-center">
            <Wallet size={28} />
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">رصيد المحفظة</p>
            <p className="text-2xl font-bold text-gray-900">150 ج.م</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-xl flex items-center justify-center">
            <Star size={28} />
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">نقاط الولاء</p>
            <p className="text-2xl font-bold text-gray-900">450 نقطة</p>
          </div>
        </div>
      </div>

      {/* Recent Orders Overview */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-8">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h3 className="font-bold text-gray-900 text-lg">أحدث الطلبات</h3>
          <a href="/account/orders" className="text-sm text-[#008e5c] hover:underline font-bold">عرض الكل</a>
        </div>
        <div className="p-6">
          <div className="border border-gray-100 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gray-50 text-gray-500 rounded-lg flex items-center justify-center"><ShoppingBag size={24} /></div>
              <div>
                <p className="font-bold text-gray-900">طلب رقم #ORD-2023-991</p>
                <p className="text-sm text-gray-500">تم الطلب في 24 أكتوبر 2023</p>
              </div>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-sm text-gray-500 mb-1">الحالة</p>
                <span className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-xs font-bold">جاري التجهيز</span>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500 mb-1">الإجمالي</p>
                <p className="font-bold text-gray-900">124.50 ج.م</p>
              </div>
              <button className="text-[#008e5c] bg-[#e8f5e9] px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#008e5c] hover:text-white transition-colors">
                تتبع الطلب
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
