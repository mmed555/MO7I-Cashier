"use client";

import Link from "next/link";
import { ShoppingBag, Calendar, Package } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function OrdersPage() {
  const { customer, formatPrice, storeHref } = useStorefront();
  if (!customer) return null;

  const orders = customer.orders;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-2xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">
        سجل الطلبات ({orders.length})
      </h2>

      {orders.length === 0 ? (
        <div className="py-12 text-center text-gray-500">
          <ShoppingBag className="mx-auto text-gray-300 mb-3" size={44} />
          <p className="text-sm mb-5">لم تقم بإجراء أي طلبات بعد.</p>
          <Link
            href={storeHref("/shop")}
            className="inline-block bg-[#0F4C3A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
          >
            تصفح المتجر
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="border border-gray-100 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#0F4C3A] transition-colors"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-gray-50 text-gray-500 rounded-xl flex items-center justify-center shrink-0">
                  <ShoppingBag size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base mb-1" dir="ltr">
                    #{order.id}
                  </h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} /> {order.date}
                    </span>
                    <span className="flex items-center gap-1">
                      <Package size={14} /> {order.items.length} منتجات
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 md:mr-auto">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
                  {order.status}
                </span>
                <p className="font-bold text-gray-900 text-base">{formatPrice(order.total)}</p>
              </div>

              <Link
                href={storeHref(`/account/orders/${encodeURIComponent(order.id)}`)}
                className="text-center text-[#0F4C3A] bg-[#ECFDF5] px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#0F4C3A] hover:text-white transition-colors"
              >
                عرض التفاصيل
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
