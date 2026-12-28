"use client";

import Link from "next/link";
import { Package, Wallet, Star, ShoppingBag } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function DashboardOverview() {
  const { customer, formatPrice, storeHref } = useStorefront();
  if (!customer) return null;

  const recentOrders = customer.orders.slice(0, 3);

  return (
    <div className="space-y-6">
      <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-4 sm:mb-6">
        مرحباً، {customer.name}
      </h2>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
            <Package size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-sm text-gray-500 mb-1">إجمالي الطلبات</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900">{customer.orders.length}</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-green-50 text-green-600 rounded-xl flex items-center justify-center shrink-0">
            <Wallet size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-sm text-gray-500 mb-1">رصيد المحفظة</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900 truncate">
              {formatPrice(customer.walletBalance)}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-orange-50 text-orange-500 rounded-xl flex items-center justify-center shrink-0">
            <Star size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-sm text-gray-500 mb-1">نقاط الولاء</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900">{customer.loyaltyPoints} نقطة</p>
          </div>
        </div>
      </div>

      {/* Recent Orders Overview */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-6 sm:mt-8">
        <div className="p-4 sm:p-6 border-b border-gray-100 flex justify-between items-center gap-3">
          <h3 className="font-bold text-gray-900 text-base sm:text-lg">أحدث الطلبات</h3>
          <Link
            href={storeHref("/account/orders")}
            className="text-sm text-[#0F4C3A] hover:underline font-bold"
          >
            عرض الكل
          </Link>
        </div>
        <div className="p-4 sm:p-6">
          {recentOrders.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ShoppingBag className="mx-auto text-gray-300 mb-3" size={36} />
              <p className="text-sm mb-4">لا توجد طلبات مسجلة في حسابك حتى الآن.</p>
              <Link
                href={storeHref("/shop")}
                className="inline-block bg-[#0F4C3A] text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
              >
                ابدأ التسوق
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="border border-gray-100 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 bg-gray-50 text-gray-500 rounded-lg flex items-center justify-center shrink-0">
                      <ShoppingBag size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 truncate" dir="ltr">
                        #{order.id}
                      </p>
                      <p className="text-xs text-gray-500">{order.date}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 sm:gap-5 w-full md:w-auto">
                    <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs font-bold">
                      {order.status}
                    </span>
                    <p className="font-bold text-gray-900">{formatPrice(order.total)}</p>
                    <Link
                      href={storeHref(`/account/orders/${encodeURIComponent(order.id)}`)}
                      className="text-[#0F4C3A] bg-[#ECFDF5] px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#0F4C3A] hover:text-white transition-colors"
                    >
                      التفاصيل
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
