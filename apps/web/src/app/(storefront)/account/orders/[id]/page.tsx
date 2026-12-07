"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, MapPin, CheckCircle2, Package, ShoppingBag } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const orderId = decodeURIComponent(params?.id || "");
  const { customer, formatPrice, storeHref } = useStorefront();

  if (!customer) return null;

  const order = customer.orders.find((o) => o.id === orderId);

  if (!order) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-10 text-center">
        <ShoppingBag className="mx-auto text-gray-300 mb-4" size={44} />
        <h2 className="text-xl font-bold text-gray-900 mb-2">لم يتم العثور على الطلب</h2>
        <p className="text-sm text-gray-500 mb-6">
          الطلب المطلوب غير موجود في سجل طلباتك الحالي.
        </p>
        <Link
          href={storeHref("/account/orders")}
          className="inline-block bg-[#0F4C3A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
        >
          العودة لسجل الطلبات
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link
          href={storeHref("/account/orders")}
          className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-sm border border-gray-100 hover:bg-gray-50 transition-colors"
        >
          <ArrowRight size={20} className="text-gray-600" />
        </Link>
        <h2 className="text-2xl font-bold text-gray-900">
          تفاصيل الطلب <span dir="ltr">#{order.id}</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="font-bold text-gray-900 text-lg">
                المنتجات ({order.items.length})
              </h3>
              <p className="text-sm text-gray-500 mt-1">تاريخ الطلب: {order.date}</p>
            </div>
            <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Package size={14} />
              {order.status}
            </span>
          </div>

          <div className="divide-y divide-gray-100">
            {order.items.map((item) => (
              <div key={item.id} className="p-5 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-16 h-16 bg-[#f9fafb] rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">📦</span>
                  )}
                </div>
                <div className="flex-1 text-center sm:text-right">
                  <h4 className="font-bold text-gray-900">{item.name}</h4>
                  <p className="text-sm text-gray-500 mt-1">
                    {item.unit} × {item.qty}
                  </p>
                </div>
                <div className="font-bold text-[#0F4C3A] text-base">
                  {formatPrice(item.price * item.qty)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">
              تفاصيل التوصيل والدفع
            </h3>

            <div className="mb-4">
              <span className="text-xs text-gray-400 font-bold block mb-1">عنوان التوصيل</span>
              <p className="text-sm text-gray-800 flex items-start gap-2">
                <MapPin size={16} className="text-[#0F4C3A] shrink-0 mt-0.5" />
                <span>{order.shippingAddress}</span>
              </p>
            </div>

            <div>
              <span className="text-xs text-gray-400 font-bold block mb-1">طريقة الدفع</span>
              <p className="text-sm text-gray-800 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#0F4C3A]" />
                <span>{order.paymentMethod}</span>
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">
              ملخص الفاتورة
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>المجموع الفرعي:</span>
                <span className="font-bold text-gray-800">{formatPrice(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>الضريبة:</span>
                <span className="font-bold text-gray-800">{formatPrice(order.tax)}</span>
              </div>
              <div className="border-t border-gray-100 pt-3 flex justify-between items-center mt-2">
                <span className="font-bold text-gray-900 text-base">الإجمالي:</span>
                <span className="text-xl font-black text-[#0F4C3A]">
                  {formatPrice(order.total)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
