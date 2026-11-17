"use client";

import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Search, MapPin, Heart, ShoppingCart, User } from "lucide-react";
import Dropdown from "./Dropdown";

export default function Header() {
  const [searchQuery, setSearchQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showMiniCart, setShowMiniCart] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  // Dummy suggestions based on search
  const suggestions = [
    "طماطم بلدي طازجة",
    "طماطم كرزية",
    "عصير طماطم مركز",
    "صلصة طماطم"
  ].filter(item => item.includes(searchQuery));

  // Dummy cart items
  const cartItems = [
    { id: 1, name: "بروكلي طازج مقطع", price: 14.99, qty: 1, img: "🥦" },
    { id: 2, name: "طماطم بلدي", price: 12.00, qty: 2, img: "🍅" },
  ];

  const cartTotal = cartItems.reduce((total, item) => total + (item.price * item.qty), 0);

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
      if (cartRef.current && !cartRef.current.contains(event.target as Node)) {
        setShowMiniCart(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="bg-white py-4 border-b border-gray-100 relative z-50">
      <div className="container mx-auto px-4 flex items-center justify-between gap-4 flex-wrap md:flex-nowrap">
        
        {/* Logo */}
        <Link href="/" className="flex items-center shrink-0">
          <img src="/logo.png" alt="Logo" className="h-12 w-auto object-contain" />
        </Link>

        {/* Search Bar (Smart Search) */}
        <div className="flex-1 max-w-3xl flex items-center w-full order-last md:order-none mt-4 md:mt-0 relative z-40" ref={searchRef}>
          <div className="flex w-full border-2 border-[#008e5c] rounded-full bg-white relative">
            <div className="border-l border-gray-200 shrink-0 relative z-50 h-full">
               <Dropdown 
                 options={[
                   { value: "all", label: "كل الأقسام" },
                   { value: "veg", label: "خضروات" },
                   { value: "fruits", label: "فواكه" },
                   { value: "meat", label: "لحوم" }
                 ]}
                 value="all"
                 className="min-w-[130px] h-full"
                 buttonClassName="rounded-r-full bg-gray-50 hover:bg-gray-100"
               />
            </div>
            <input 
              type="text" 
              placeholder="ابحث عن منتج أو علامة تجارية..." 
              className="flex-1 px-4 py-3 outline-none text-sm text-gray-700 bg-transparent relative z-40 w-full"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSuggestions(e.target.value.length > 0);
              }}
              onFocus={() => {
                if (searchQuery.length > 0) setShowSuggestions(true);
              }}
            />
            <button className="bg-[#008e5c] text-white px-8 flex items-center justify-center hover:bg-[#0e8c56] transition-colors rounded-l-full z-40 relative">
              <Search size={20} />
            </button>
          </div>

          {/* Auto-complete Suggestions Dropdown */}
          {showSuggestions && (
            <div className="absolute top-full mt-2 w-full bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
              <div className="p-2">
                {suggestions.length > 0 ? (
                  suggestions.map((item, idx) => (
                    <div key={idx} className="px-4 py-3 hover:bg-gray-50 cursor-pointer rounded-xl flex items-center gap-3 transition-colors">
                      <Search size={16} className="text-gray-400" />
                      <span className="text-gray-700 text-sm">{item}</span>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-3 text-gray-500 text-sm text-center">لا توجد نتائج مطابقة</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Location & Actions */}
        <div className="flex items-center gap-6 flex-shrink-0 z-50">
          {/* Location */}
          <div className="hidden lg:flex items-center gap-2 text-gray-600">
            <MapPin size={20} className="text-gray-400" />
            <div className="flex flex-col">
              <span className="text-xs text-gray-400">موقع التوصيل</span>
              <span className="text-sm font-medium text-gray-800">الرياض، السعودية</span>
            </div>
          </div>

          {/* Icons */}
          <div className="flex items-center gap-4 relative">
            {/* Account */}
            <Link href="/account" className="relative text-gray-600 hover:text-[#008e5c] transition-colors p-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </Link>

            {/* Wishlist */}
            <Link href="/wishlist" className="relative text-gray-600 hover:text-[#008e5c] transition-colors p-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              <span className="absolute top-0 right-0 bg-orange-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">0</span>
            </Link>
            
            {/* Cart with Mini Cart Dropdown */}
            <div className="relative" ref={cartRef}>
              <button 
                onClick={() => setShowMiniCart(!showMiniCart)}
                className="relative text-gray-600 hover:text-[#008e5c] transition-colors p-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
                <span className="absolute top-0 right-0 bg-[#008e5c] text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">{cartItems.length}</span>
              </button>

              {/* Mini Cart Dropdown */}
              {showMiniCart && (
                <div className="absolute top-full left-0 mt-4 w-80 bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
                  <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                    <h4 className="font-bold text-gray-800">سلة المشتريات ({cartItems.length})</h4>
                    <button onClick={() => setShowMiniCart(false)} className="text-gray-400 hover:text-gray-600">
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                  </div>
                  
                  <div className="max-h-60 overflow-y-auto p-4 flex flex-col gap-4">
                    {cartItems.map(item => (
                      <div key={item.id} className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-gray-50 rounded-lg flex items-center justify-center text-3xl shrink-0">
                          {item.img}
                        </div>
                        <div className="flex-1">
                          <h5 className="text-sm font-bold text-gray-800 line-clamp-1">{item.name}</h5>
                          <p className="text-xs text-gray-500 mt-1">{item.qty} × ${item.price}</p>
                        </div>
                        <button className="text-red-400 hover:text-red-600 p-2">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 bg-gray-50 border-t border-gray-100">
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-gray-600">المجموع:</span>
                      <span className="font-bold text-lg text-[#008e5c]">${cartTotal.toFixed(2)}</span>
                    </div>
                    <div className="flex gap-2">
                      <Link href="/cart" onClick={() => setShowMiniCart(false)} className="flex-1 text-center bg-white border border-[#008e5c] text-[#008e5c] py-2 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors">
                        عرض السلة
                      </Link>
                      <Link href="/checkout" onClick={() => setShowMiniCart(false)} className="flex-1 text-center bg-[#008e5c] text-white py-2 rounded-xl text-sm font-bold hover:bg-[#0e8c56] transition-colors">
                        الدفع
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </header>
  );
}
