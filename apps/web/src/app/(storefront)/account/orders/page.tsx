import Link from "next/link";
import { ShoppingBag, Calendar, Package } from "lucide-react";

export default function OrdersPage() {
  const orders = [
    { id: "ORD-2023-991", date: "24 أكتوبر 2023", status: "جاري التجهيز", total: "124.50", items: 3 },
    { id: "ORD-2023-842", date: "15 سبتمبر 2023", status: "مكتمل", total: "340.00", items: 8 },
    { id: "ORD-2023-711", date: "02 أغسطس 2023", status: "ملغي", total: "85.00", items: 2 },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case "مكتمل": return "bg-green-100 text-green-600";
      case "جاري التجهيز": return "bg-orange-100 text-orange-600";
      case "ملغي": return "bg-red-100 text-red-600";
      default: return "bg-gray-100 text-gray-600";
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-2xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">سجل الطلبات</h2>
      
      <div className="space-y-4">
        {orders.map((order) => (
          <div key={order.id} className="border border-gray-100 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-[#0F4C3A] transition-colors">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 bg-gray-50 text-gray-500 rounded-xl flex items-center justify-center shrink-0">
                <ShoppingBag size={24} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-lg mb-1">طلب رقم #{order.id}</h3>
                <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
                  <span className="flex items-center gap-1"><Calendar size={14} /> {order.date}</span>
                  <span className="flex items-center gap-1"><Package size={14} /> {order.items} منتجات</span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-6 md:ml-auto">
              <div className="text-right">
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${getStatusColor(order.status)}`}>
                  {order.status}
                </span>
              </div>
              <div className="text-right">
                <p className="font-bold text-gray-900 text-lg">{order.total} ج.م</p>
              </div>
            </div>
            
            <div className="flex gap-2 w-full md:w-auto mt-4 md:mt-0">
              <Link href={`/account/orders/${order.id}`} className="flex-1 md:flex-none text-center text-[#0F4C3A] bg-[#ECFDF5] px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#0F4C3A] hover:text-white transition-colors">
                عرض التفاصيل
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
