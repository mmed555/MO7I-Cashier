"use client";

import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { authFetch, getStoredUser } from "@/lib/api";
import { useStoreCurrency, formatCurrency } from "@/lib/store-currency";

export default function ProductGrid() {
  const { currencyCode } = useStoreCurrency();
  const storedUser = getStoredUser<{ tenant?: { name?: string } }>();
  const storeName = storedUser?.tenant?.name || "المتجر";
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    authFetch("/api/products")
      .then((res) => res.json())
      .then((payload) => {
        const list = Array.isArray(payload) ? payload : payload?.data || [];
        const formatted = list.map((item: any) => ({
          id: item.id,
          name: item.name_ar || item.name,
          unit: item.unit?.name_ar || "قطعة",
          price: item.sell_price ?? item.price ?? 0,
          oldPrice: item.compare_at_price || null,
          rating: item.rating || null,
          img: item.category?.name_ar?.includes("فاكه") || item.category === "Fruits" ? "🍎" : "📦",
          badge: null,
        }));
        setProducts(formatted);
      })
      .catch((err) => console.error(err));
  }, []);

  return (
    <section className="my-16">
      <div className="flex justify-between items-end mb-8">
        <h3 className="text-2xl font-bold text-gray-900">عروض اليوم</h3>
        <div className="flex items-center gap-2">
          <button className="text-sm font-medium text-gray-500 hover:text-[#0F4C3A]">عرض كل الصفقات</button>
          <div className="flex gap-1">
            <button className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">&lt;</button>
            <button className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">&gt;</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
        {products.map((product, index) => (
          <motion.div 
            key={product.id} 
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] hover:shadow-lg transition-all group flex flex-col relative"
          >
            
            {/* Badge */}
            {product.badge && (
              <div className="absolute top-4 right-4 bg-[#ECFDF5] text-[#0F4C3A] text-xs font-bold px-2 py-1 rounded-md z-10">
                {product.badge}
              </div>
            )}

            {/* Image */}
            <div className="h-48 bg-[#f9fafb] rounded-xl flex items-center justify-center text-7xl mb-4 group-hover:scale-105 transition-transform">
              {product.img}
            </div>
            
            {/* Details */}
            <div className="flex-1 flex flex-col">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl font-bold text-[#0F4C3A]">{formatCurrency(product.price, currencyCode)}</span>
                {product.oldPrice && (
                  <span className="text-sm text-gray-400 line-through">{formatCurrency(product.oldPrice, currencyCode)}</span>
                )}
                <span className="text-xs text-gray-500 mr-auto">/ {product.unit}</span>
              </div>

              <h4 className="font-bold text-gray-800 text-sm mb-1 line-clamp-2">{product.name}</h4>
              <p className="text-xs text-gray-400 mb-4">{storeName}</p>
              
              {/* Add Button */}
              <button className="mt-auto w-full bg-[#ECFDF5] text-[#0F4C3A] font-bold py-2 rounded-xl hover:bg-[#0F4C3A] hover:text-white transition-colors flex items-center justify-center gap-2">
                <span>إضافة</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
