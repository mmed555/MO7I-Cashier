"use client";

import Link from "next/link";
import { useState } from "react";
import PageGuard from "../../../components/PageGuard";

export default function CartPage() {
  const [items, setItems] = useState([
    { id: 1, name: "بروكلي طازج مقطع", weight: "1 كيلو", price: 14.99, qty: 1, img: "🥦" },
    { id: 2, name: "طماطم بلدي", weight: "1 كيلو", price: 12.00, qty: 2, img: "🍅" },
    { id: 3, name: "دجاج مبرد كامل", weight: "1 قطعة", price: 45.00, qty: 1, img: "🍗" },
  ]);

  const updateQty = (id: number, delta: number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const newQty = Math.max(1, item.qty + delta);
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const removeItem = (id: number) => {
    setItems(items.filter(item => item.id !== id));
  };

  const subtotal = items.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const shipping = 15.00;
  const total = subtotal + shipping;

  return (
    <PageGuard pageKey="storefront_cart">
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#0F4C3A]">الرئيسية</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">سلة المشتريات</span>
        </div>
      </div>

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
        {/* Cart Items List */}
        <div className="w-full lg:w-2/3">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">سلة المشتريات ({items.length})</h2>
          
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            {/* Table Header */}
            <div className="grid grid-cols-12 gap-4 p-4 bg-gray-50 border-b border-gray-100 text-sm font-bold text-gray-600 text-center">
              <div className="col-span-5 text-right">المنتج</div>
              <div className="col-span-2">السعر</div>
              <div className="col-span-3">الكمية</div>
              <div className="col-span-2">الإجمالي</div>
            </div>

            {/* Table Body */}
            {items.map(item => (
              <div key={item.id} className="grid grid-cols-12 gap-4 p-4 border-b border-gray-100 items-center text-center group">
                <div className="col-span-5 flex items-center gap-4 text-right">
                  <div className="w-20 h-20 bg-[#f9fafb] rounded-xl flex items-center justify-center text-4xl shrink-0">
                    {item.img}
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-800 line-clamp-1">{item.name}</h4>
                    <p className="text-xs text-gray-500 mt-1">{item.weight}</p>
                  </div>
                </div>
                
                <div className="col-span-2 font-bold text-gray-600">
                  ${item.price.toFixed(2)}
                </div>
                
                <div className="col-span-3 flex items-center justify-center">
                  <div className="flex items-center bg-gray-50 rounded-full border border-gray-200">
                    <button onClick={() => updateQty(item.id, -1)} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-[#0F4C3A]">-</button>
                    <span className="w-8 text-center font-bold text-gray-800">{item.qty}</span>
                    <button onClick={() => updateQty(item.id, 1)} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-[#0F4C3A]">+</button>
                  </div>
                </div>
                
                <div className="col-span-2 flex items-center justify-between">
                  <span className="font-bold text-[#0F4C3A]">
                    ${(item.price * item.qty).toFixed(2)}
                  </span>
                  <button onClick={() => removeItem(item.id)} className="text-red-300 hover:text-red-500 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                  </button>
                </div>
              </div>
            ))}
            
            {items.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                سلة المشتريات فارغة.
              </div>
            )}
          </div>
        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-1/3">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
            <h3 className="text-xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">ملخص الطلب</h3>
            
            <div className="flex flex-col gap-4 mb-6">
              <div className="flex justify-between text-gray-600">
                <span>المجموع الفرعي:</span>
                <span className="font-bold text-gray-800">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>رسوم التوصيل:</span>
                <span className="font-bold text-gray-800">${shipping.toFixed(2)}</span>
              </div>
              <div className="border-t border-gray-100 pt-4 flex justify-between items-center">
                <span className="text-lg font-bold text-gray-900">الإجمالي الكلي:</span>
                <span className="text-2xl font-bold text-[#0F4C3A]">${total.toFixed(2)}</span>
              </div>
            </div>

            {/* Promo Code */}
            <div className="mb-6">
              <div className="flex">
                <input type="text" placeholder="أدخل كود الخصم" className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-r-xl outline-none focus:border-[#0F4C3A] text-sm" />
                <button className="bg-gray-800 text-white px-6 rounded-l-xl font-bold text-sm hover:bg-gray-700 transition-colors">
                  تطبيق
                </button>
              </div>
            </div>

            <Link href="/checkout" className="w-full bg-[#0F4C3A] text-white py-4 rounded-xl font-bold text-lg hover:bg-[#0D3F31] transition-colors flex items-center justify-center gap-2 shadow-md">
              <span>إتمام الطلب</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </Link>
            
            <p className="text-center text-xs text-gray-400 mt-4">
              بالضغط على "إتمام الطلب"، أنت توافق على شروط الخدمة وسياسة الخصوصية.
            </p>
          </div>
        </div>
      </div>
    </div>
    </PageGuard>
  );
}
