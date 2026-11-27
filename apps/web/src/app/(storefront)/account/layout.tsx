"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, MapPin, Wallet, Heart, Settings, LogOut, User } from "lucide-react";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const navItems = [
    { name: "لوحة التحكم", href: "/account", icon: <LayoutDashboard size={20} /> },
    { name: "طلباتي", href: "/account/orders", icon: <Package size={20} /> },
    { name: "العناوين", href: "/account/addresses", icon: <MapPin size={20} /> },
    { name: "المحفظة والنقاط", href: "/account/wallet", icon: <Wallet size={20} /> },
    { name: "المفضلة", href: "/wishlist", icon: <Heart size={20} /> },
    { name: "إعدادات الحساب", href: "/account/settings", icon: <Settings size={20} /> },
  ];

  return (
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#0F4C3A]">الرئيسية</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">حسابي</span>
        </div>
      </div>

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
        {/* Sidebar */}
        <aside className="w-full lg:w-1/4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center gap-4">
              <div className="w-14 h-14 bg-[#ECFDF5] rounded-full flex items-center justify-center text-[#0F4C3A]">
                <User size={28} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">أحمد محمد</h3>
                <p className="text-sm text-gray-500">ahmed@example.com</p>
              </div>
            </div>
            <nav className="p-4 flex flex-col gap-2">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link 
                    key={item.name} 
                    href={item.href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${isActive ? "bg-[#0F4C3A] text-white font-bold" : "text-gray-600 hover:bg-gray-50 hover:text-[#0F4C3A]"}`}
                  >
                    <span>{item.icon}</span>
                    <span>{item.name}</span>
                  </Link>
                );
              })}
              <button className="flex items-center gap-3 px-4 py-3 rounded-xl text-red-500 hover:bg-red-50 transition-colors text-right w-full mt-4 border-t border-gray-100">
                <LogOut size={20} />
                <span>تسجيل الخروج</span>
              </button>
            </nav>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="w-full lg:w-3/4">
          {children}
        </main>
      </div>
    </div>
  );
}
