"use client";

import { motion } from "framer-motion";
import { useState, useEffect } from "react";

export default function ProductGrid() {
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    fetch("http://localhost:8001/api/products")
      .then((res) => res.json())
      .then((data) => {
        // Map backend data to match the frontend structure for now
        const formatted = data.map((item: any) => ({
          id: item.id,
          name: item.name,
          weight: "1 كيلو", // Mock
          price: item.price,
          oldPrice: "28.00", // Mock
          rating: 4.8,
          reviews: "17k",
          img: item.category === "Fruits" ? "🍎" : "🥛",
          badge: null,
        }));
        setProducts(formatted);
      })
      .catch((err) => console.error(err));
  }, []);

  return (
    <section className="my-16">
      <div className="flex justify-between items-end mb-8">
        <h3 className="text-2xl font-bold text-gray-900">مبيعات سريعة اليوم</h3>
        <div className="flex items-center gap-2">
          <button className="text-sm font-medium text-gray-500 hover:text-[#008e5c]">عرض كل الصفقات</button>
          <div className="flex gap-1">
            <button className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:bg-[#008e5c] hover:text-white hover:border-[#008e5c] transition-colors">&lt;</button>
            <button className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:bg-[#008e5c] hover:text-white hover:border-[#008e5c] transition-colors">&gt;</button>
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
            className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#008e5c] hover:shadow-lg transition-all group flex flex-col relative"
          >
            
            {/* Badge */}
            {product.badge && (
              <div className="absolute top-4 right-4 bg-[#e8f5e9] text-[#008e5c] text-xs font-bold px-2 py-1 rounded-md z-10">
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
                <span className="text-xl font-bold text-[#008e5c]">${product.price}</span>
                {product.oldPrice && (
                  <span className="text-sm text-gray-400 line-through">${product.oldPrice}</span>
                )}
                <span className="text-xs text-gray-500 mr-auto">/ {product.weight}</span>
              </div>
              
              <div className="flex items-center gap-1 mb-2 text-xs text-gray-500">
                <div className="flex text-yellow-400">
                  {"★".repeat(Math.floor(product.rating))}
                  <span className="text-gray-300">★</span>
                </div>
                <span>{product.rating} ({product.reviews})</span>
              </div>

              <h4 className="font-bold text-gray-800 text-sm mb-1 line-clamp-2">{product.name}</h4>
              <p className="text-xs text-gray-400 mb-4">بواسطة محيي سوبر ماركت</p>
              
              {/* Add Button */}
              <button className="mt-auto w-full bg-[#e8f5e9] text-[#008e5c] font-bold py-2 rounded-xl hover:bg-[#008e5c] hover:text-white transition-colors flex items-center justify-center gap-2">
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
