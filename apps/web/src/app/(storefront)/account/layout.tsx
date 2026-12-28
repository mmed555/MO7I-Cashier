"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  MapPin,
  Wallet,
  Heart,
  Settings,
  LogOut,
  User,
  LogIn,
} from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { customer, loginCustomer, logoutCustomer, store, loading, storageReady, storeHref } = useStorefront();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const navItems = [
    { name: "لوحة التحكم", href: "/account", icon: <LayoutDashboard size={20} /> },
    { name: "طلباتي", href: "/account/orders", icon: <Package size={20} /> },
    { name: "العناوين", href: "/account/addresses", icon: <MapPin size={20} /> },
    { name: "المحفظة والنقاط", href: "/account/wallet", icon: <Wallet size={20} /> },
    { name: "المفضلة", href: "/wishlist", icon: <Heart size={20} /> },
    { name: "إعدادات الحساب", href: "/account/settings", icon: <Settings size={20} /> },
  ];

  const handleGuestSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg("يرجى إدخال الاسم الكامل.");
      return;
    }
    if (!phone.trim()) {
      setErrorMsg("يرجى إدخال رقم الجوال.");
      return;
    }
    loginCustomer({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
    });
  };

  return (
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-3.5 sm:py-4 mb-5 sm:mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">حسابي</span>
        </div>
      </div>

      {!storageReady || loading ? (
        <div className="container mx-auto px-4 py-12">
          <div className="max-w-md mx-auto bg-white rounded-3xl shadow-sm border border-gray-100 p-8 sm:p-10 text-center">
            <div className="w-8 h-8 border-2 border-[#0F4C3A] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-bold text-gray-600">جاري تحميل حساب العميل...</p>
          </div>
        </div>
      ) : !customer ? (
        <div className="container mx-auto px-4 py-4 sm:py-6">
          <div className="max-w-md mx-auto bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-8">
            <div className="w-14 h-14 bg-[#ECFDF5] text-[#0F4C3A] rounded-2xl flex items-center justify-center mx-auto mb-5">
              <LogIn size={26} />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 text-center mb-2">
              تسجيل الدخول لحساب العميل
            </h1>
            <p className="text-sm text-gray-500 text-center mb-6">
              {`أدخل بياناتك لمتابعة طلباتك وعناوين التوصيل في ${store?.name || "المتجر"}.`}
            </p>

            {errorMsg && (
              <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleGuestSignIn} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  الاسم الكامل *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="أدخل اسمك"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  رقم الجوال *
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05xxxxxxxx"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  البريد الإلكتروني (اختياري)
                </label>
                <input
                  type="email"
                  inputMode="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm text-left"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#0F4C3A] text-white py-3.5 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors shadow-sm"
              >
                متابعة إلى حسابي
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-gray-100 text-center">
              <p className="text-xs text-gray-500 mb-2">هل أنت صاحب متجر أو كاشير؟</p>
              <Link
                href="/login"
                className="text-sm font-bold text-[#0F4C3A] hover:underline"
              >
                تسجيل الدخول إلى لوحة التحكم
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-5 lg:gap-8">
          {/* Sidebar / Mobile Horizontal Pills */}
          <aside className="w-full lg:w-1/4 shrink-0">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-14 sm:h-14 bg-[#ECFDF5] rounded-full flex items-center justify-center text-[#0F4C3A] shrink-0">
                    <User size={24} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">{customer.name}</h3>
                    <p className="text-xs text-gray-500 truncate" dir="ltr">
                      {customer.email || customer.phone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logoutCustomer}
                  aria-label="تسجيل الخروج"
                  className="lg:hidden size-10 rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors"
                >
                  <LogOut size={18} />
                </button>
              </div>
              <nav className="p-3 lg:p-4 flex lg:flex-col gap-2 overflow-x-auto hide-scrollbar">
                {navItems.map((item) => {
                  const isActive =
                    item.href === "/account"
                      ? pathname === item.href
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.name}
                      href={storeHref(item.href)}
                      className={`flex items-center gap-2.5 lg:gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-xl transition-colors whitespace-nowrap shrink-0 text-sm ${
                        isActive
                          ? "bg-[#0F4C3A] text-white font-bold"
                          : "text-gray-600 hover:bg-gray-50 hover:text-[#0F4C3A]"
                      }`}
                    >
                      <span>{item.icon}</span>
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={logoutCustomer}
                  className="hidden lg:flex items-center gap-3 px-4 py-3 rounded-xl text-red-500 hover:bg-red-50 transition-colors text-right w-full mt-4 border-t border-gray-100"
                >
                  <LogOut size={20} />
                  <span>تسجيل الخروج</span>
                </button>
              </nav>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="w-full lg:w-3/4 min-w-0">{children}</div>
        </div>
      )}
    </div>
  );
}
