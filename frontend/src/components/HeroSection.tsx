"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, ChevronLeft, ShoppingCart, ChevronsDown } from "lucide-react";
import { useState, useEffect } from "react";

const slides = [
  {
    id: 1,
    title: "اطلب مقاضيك اليومية مع توصيل سريع",
    buttonText: "تصفح المتجر",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: 2,
    title: "أفضل الخضروات والفواكه الطازجة",
    buttonText: "تسوق الآن",
    image: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: 3,
    title: "منتجات عضوية 100% مضمونة",
    buttonText: "شاهد العروض",
    image: "https://images.unsplash.com/photo-1506617420156-8e4536971650?auto=format&fit=crop&w=800&q=80",
  }
];

export default function HeroSection() {
  const [currentSlide, setCurrentSlide] = useState(0);

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  useEffect(() => {
    const timer = setInterval(() => {
      nextSlide();
    }, 5000);
    return () => clearInterval(timer);
  }, [currentSlide]);

  return (
    <section className="relative mt-6 mb-20 w-full">
      {/* Main Container */}
      <div className="relative bg-[#dff0d8] rounded-[2rem] overflow-hidden w-full h-[400px] md:h-[450px] lg:h-[500px]">
        
        {/* Faint Background Pattern */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23000000\' fill-opacity=\'1\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }}></div>

        {/* Navigation Arrows */}
        <button onClick={prevSlide} className="absolute right-4 top-1/2 -translate-y-1/2 z-30 w-12 h-12 bg-white/80 hover:bg-white text-gray-800 rounded-full flex items-center justify-center shadow-md transition-all">
          <ChevronRight size={24} />
        </button>
        <button onClick={nextSlide} className="absolute left-4 top-1/2 -translate-y-1/2 z-30 w-12 h-12 bg-white/80 hover:bg-white text-gray-800 rounded-full flex items-center justify-center shadow-md transition-all">
          <ChevronLeft size={24} />
        </button>

        {/* Carousel Content */}
        <div className="relative w-full h-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0, x: -50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 50 }}
              transition={{ duration: 0.5, ease: "easeInOut" }}
              className="absolute inset-0 flex flex-col md:flex-row items-center justify-between p-8 md:p-16 lg:px-24"
            >
              
              {/* Right Content (Text) */}
              <div className="z-20 w-full md:w-1/2 text-center md:text-right">
                <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-[#1a2f33] leading-tight mb-8">
                  {slides[currentSlide].title}
                </h1>
                <button className="bg-[#4caf50] text-white px-8 py-3 rounded-full font-bold text-lg hover:bg-[#388e3c] transition-colors inline-flex items-center gap-2 shadow-sm">
                  <ShoppingCart size={20} />
                  {slides[currentSlide].buttonText}
                </button>
              </div>

              {/* Left Content (Image) */}
              <div className="z-20 w-full md:w-1/2 h-full flex items-center justify-center mt-8 md:mt-0 relative">
                {/* Floating Effect for Image */}
                <motion.div 
                  animate={{ y: [-10, 10, -10] }} 
                  transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                  className="w-64 h-64 md:w-80 md:h-80 lg:w-96 lg:h-96 relative"
                >
                  <img 
                    src={slides[currentSlide].image} 
                    alt={slides[currentSlide].title} 
                    className="w-full h-full object-cover rounded-full shadow-2xl border-4 border-white"
                  />
                </motion.div>
              </div>

            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Scroll Down Curve and Animated Arrow */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[98%] z-40 flex flex-col items-center">
        <svg width="280" height="56" viewBox="0 0 280 56" fill="none" xmlns="http://www.w3.org/2000/svg" className="block drop-shadow-sm">
          <path d="M0 0 C 70 0, 100 56, 140 56 C 180 56, 210 0, 280 0 Z" fill="#dff0d8"/>
        </svg>
        <button 
          onClick={() => window.scrollBy({ top: 600, behavior: 'smooth' })}
          className="absolute top-2 w-12 h-12 bg-[#4caf50] text-white rounded-full flex items-center justify-center shadow-lg animate-bounce hover:bg-[#388e3c] transition-colors cursor-pointer border-4 border-white"
        >
          <ChevronsDown size={24} />
        </button>
      </div>
    </section>
  );
}
