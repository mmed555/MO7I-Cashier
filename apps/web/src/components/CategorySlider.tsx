"use client";

import { motion } from "framer-motion";

const categories = [
  { name: "خضروات", items: "125+ منتج", icon: "🥬" },
  { name: "أسماك ولحوم", items: "125+ منتج", icon: "🥩" },
  { name: "حلويات", items: "125+ منتج", icon: "🍰" },
  { name: "مشروبات وعصائر", items: "125+ منتج", icon: "🧃" },
  { name: "أكل حيوانات", items: "125+ منتج", icon: "🐕" },
  { name: "فواكه طازجة", items: "125+ منتج", icon: "🍓" },
  { name: "حلوى", items: "125+ منتج", icon: "🍬" },
  { name: "أسماك ولحوم", items: "125+ منتج", icon: "🐟" },
];

export default function CategorySlider() {
  return (
    <section className="my-12">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-bold text-gray-800 hidden">الأقسام</h3>
      </div>
      
      <div className="flex items-center gap-4 overflow-x-auto pb-4 hide-scrollbar">
        {categories.map((cat, index) => (
          <motion.div 
            key={index} 
            initial={{ opacity: 0, scale: 0.8 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.4, delay: index * 0.05 }}
            className="flex flex-col items-center min-w-[120px] cursor-pointer group"
          >
            <div className="w-24 h-24 rounded-full bg-[#f4f7ec] flex items-center justify-center text-4xl mb-4 group-hover:shadow-md transition-all group-hover:-translate-y-1 border border-transparent group-hover:border-[#0F4C3A]/20">
              {cat.icon}
            </div>
            <span className="font-bold text-gray-800 text-sm group-hover:text-[#0F4C3A] transition-colors">{cat.name}</span>
            <span className="text-xs text-gray-500 mt-1">{cat.items}</span>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
