import Link from "next/link";
import { ArrowRight, Printer, Download, MapPin, Phone, CheckCircle2, Truck, Package, Clock } from "lucide-react";

export default async function OrderDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Dummy order data
  const order = {
    id: id || "ORD-2023-991",
    date: "24 أكتوبر 2023 - 10:30 صباحاً",
    status: "في الطريق", // تم الاستلام، جاري التجهيز، في الطريق، تم التوصيل
    paymentMethod: "بطاقة ائتمانية (تنتهي بـ 4242)",
    shippingAddress: "الرياض، حي الياسمين، شارع أنس بن مالك، مبنى 12",
    subtotal: 139.50,
    shipping: 15.00,
    discount: 0,
    total: 154.50,
    items: [
      { id: 1, name: "بروكلي طازج مقطع", weight: "1 كيلو", price: 14.99, qty: 1, img: "🥦" },
      { id: 2, name: "طماطم بلدي", weight: "1 كيلو", price: 12.00, qty: 2, img: "🍅" },
      { id: 3, name: "دجاج مبرد كامل", weight: "1 قطعة", price: 45.00, qty: 1, img: "🍗" },
    ]
  };

  const trackingSteps = [
    { title: "تم الاستلام", date: "24 أكتوبر, 10:30 ص", completed: true, icon: <CheckCircle2 size={24} /> },
    { title: "جاري التجهيز", date: "24 أكتوبر, 11:15 ص", completed: true, icon: <Package size={24} /> },
    { title: "في الطريق", date: "24 أكتوبر, 01:20 م", completed: true, icon: <Truck size={24} /> },
    { title: "تم التوصيل", date: "المتوقع: 02:00 م", completed: false, icon: <MapPin size={24} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/account/orders" className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-sm border border-gray-100 hover:bg-gray-50 transition-colors">
          <ArrowRight size={20} className="text-gray-600" />
        </Link>
        <h2 className="text-2xl font-bold text-gray-900">تفاصيل الطلب #{order.id}</h2>
      </div>

      {/* Tracking Timeline */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
        <h3 className="text-lg font-bold text-gray-900 mb-8">تتبع حالة الطلب</h3>
        
        <div className="relative">
          <div className="absolute top-1/2 left-0 right-0 h-1 bg-gray-100 -translate-y-1/2 mx-8 hidden sm:block"></div>
          {/* Active progress bar */}
          <div className="absolute top-1/2 right-0 h-1 bg-[#0F4C3A] -translate-y-1/2 mx-8 hidden sm:block transition-all duration-1000" style={{ width: '66%' }}></div>
          
          <div className="flex flex-col sm:flex-row justify-between gap-6 relative">
            {trackingSteps.map((step, index) => (
              <div key={index} className="flex flex-row sm:flex-col items-center sm:text-center gap-4 sm:gap-2 bg-white relative z-10 sm:w-1/4">
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 border-4 border-white transition-colors duration-500 ${step.completed ? 'bg-[#0F4C3A] text-white shadow-md' : 'bg-gray-100 text-gray-400'}`}>
                  {step.icon}
                </div>
                <div>
                  <h4 className={`font-bold ${step.completed ? 'text-gray-900' : 'text-gray-500'}`}>{step.title}</h4>
                  <p className="text-xs text-gray-500 mt-1">{step.date}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Invoice / Items */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="font-bold text-gray-900 text-lg">المنتجات ({order.items.length})</h3>
              <p className="text-sm text-gray-500 mt-1">تاريخ الطلب: {order.date}</p>
            </div>
            <div className="flex gap-2">
              <button className="flex items-center gap-2 bg-gray-50 border border-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-bold hover:bg-gray-100 transition-colors">
                <Printer size={16} />
                طباعة
              </button>
              <button className="flex items-center gap-2 bg-gray-50 border border-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-bold hover:bg-gray-100 transition-colors">
                <Download size={16} />
                PDF
              </button>
            </div>
          </div>
          
          <div className="divide-y divide-gray-100">
            {order.items.map((item) => (
              <div key={item.id} className="p-6 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-16 h-16 bg-[#f9fafb] rounded-xl flex items-center justify-center text-3xl shrink-0">
                  {item.img}
                </div>
                <div className="flex-1 text-center sm:text-right">
                  <h4 className="font-bold text-gray-900">{item.name}</h4>
                  <p className="text-sm text-gray-500 mt-1">{item.weight} × {item.qty}</p>
                </div>
                <div className="font-bold text-[#0F4C3A] text-lg">
                  {(item.price * item.qty).toFixed(2)} ج.م
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Order Details & Summary */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">تفاصيل التوصيل والدفع</h3>
            
            <div className="mb-4">
              <span className="text-xs text-gray-400 font-bold uppercase block mb-1">عنوان التوصيل</span>
              <p className="text-sm text-gray-800 flex items-start gap-2">
                <MapPin size={16} className="text-[#0F4C3A] shrink-0 mt-0.5" />
                <span>{order.shippingAddress}</span>
              </p>
            </div>
            
            <div className="mb-4">
              <span className="text-xs text-gray-400 font-bold uppercase block mb-1">طريقة الدفع</span>
              <p className="text-sm text-gray-800 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#0F4C3A]" />
                {order.paymentMethod}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">الفاتورة</h3>
            
            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>المجموع الفرعي:</span>
                <span className="font-bold text-gray-800">{order.subtotal.toFixed(2)} ج.م</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>رسوم التوصيل:</span>
                <span className="font-bold text-gray-800">{order.shipping.toFixed(2)} ج.م</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>الخصم:</span>
                  <span className="font-bold">-{order.discount.toFixed(2)} ج.م</span>
                </div>
              )}
              <div className="border-t border-gray-100 pt-3 flex justify-between items-center mt-2">
                <span className="font-bold text-gray-900 text-base">الإجمالي:</span>
                <span className="text-xl font-bold text-[#0F4C3A]">{order.total.toFixed(2)} ج.م</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
