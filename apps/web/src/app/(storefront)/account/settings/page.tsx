"use client";

import { User, Mail, Phone, Lock, Bell, Shield } from "lucide-react";
import { useState } from "react";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("profile");

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="border-b border-gray-100">
        <nav className="flex overflow-x-auto hide-scrollbar">
          <button 
            onClick={() => setActiveTab("profile")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 ${activeTab === "profile" ? "border-[#0F4C3A] text-[#0F4C3A]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            المعلومات الشخصية
          </button>
          <button 
            onClick={() => setActiveTab("security")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 ${activeTab === "security" ? "border-[#0F4C3A] text-[#0F4C3A]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            الأمان وكلمة المرور
          </button>
          <button 
            onClick={() => setActiveTab("notifications")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 ${activeTab === "notifications" ? "border-[#0F4C3A] text-[#0F4C3A]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            الإشعارات
          </button>
        </nav>
      </div>

      <div className="p-6 md:p-8">
        {activeTab === "profile" && (
          <div className="max-w-2xl animate-in fade-in slide-in-from-right-4">
            <h2 className="text-xl font-bold text-gray-900 mb-6">تحديث المعلومات الشخصية</h2>
            
            <div className="flex flex-col sm:flex-row gap-6 mb-8">
              <div className="w-24 h-24 bg-[#ECFDF5] rounded-full flex items-center justify-center text-[#0F4C3A] relative group cursor-pointer shrink-0">
                <User size={40} />
                <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-white text-xs font-bold">تغيير الصورة</span>
                </div>
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">الاسم الكامل</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                      <User size={18} />
                    </div>
                    <input type="text" defaultValue="أحمد محمد" className="w-full pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                  </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">البريد الإلكتروني</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                        <Mail size={18} />
                      </div>
                      <input type="email" defaultValue="ahmed@example.com" className="w-full pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">رقم الهاتف</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                        <Phone size={18} />
                      </div>
                      <input type="tel" defaultValue="0512345678" className="w-full pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors text-left" dir="ltr" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex justify-end pt-4 border-t border-gray-100">
              <button className="bg-[#0F4C3A] text-white px-8 py-3 rounded-xl font-bold hover:bg-[#0D3F31] transition-colors shadow-sm">
                حفظ التغييرات
              </button>
            </div>
          </div>
        )}

        {activeTab === "security" && (
          <div className="max-w-2xl animate-in fade-in slide-in-from-right-4">
            <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Shield className="text-[#0F4C3A]" />
              تغيير كلمة المرور
            </h2>
            
            <form className="space-y-4 mb-8">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">كلمة المرور الحالية</label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                    <Lock size={18} />
                  </div>
                  <input type="password" placeholder="••••••••" className="w-full pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                </div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">كلمة المرور الجديدة</label>
                  <input type="password" placeholder="••••••••" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">تأكيد كلمة المرور</label>
                  <input type="password" placeholder="••••••••" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                </div>
              </div>
            </form>
            
            <div className="flex justify-end pt-4 border-t border-gray-100">
              <button className="bg-gray-800 text-white px-8 py-3 rounded-xl font-bold hover:bg-gray-900 transition-colors shadow-sm">
                تحديث كلمة المرور
              </button>
            </div>
          </div>
        )}

        {activeTab === "notifications" && (
          <div className="max-w-2xl animate-in fade-in slide-in-from-right-4">
            <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Bell className="text-[#0F4C3A]" />
              تفضيلات الإشعارات
            </h2>
            
            <div className="space-y-6 mb-8">
              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:border-[#0F4C3A] transition-colors">
                <div>
                  <h4 className="font-bold text-gray-900">إشعارات الطلبات</h4>
                  <p className="text-sm text-gray-500 mt-1">احصل على تحديثات فورية حول حالة طلباتك عبر رسائل SMS.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0F4C3A]"></div>
                </label>
              </div>

              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:border-[#0F4C3A] transition-colors">
                <div>
                  <h4 className="font-bold text-gray-900">العروض الترويجية</h4>
                  <p className="text-sm text-gray-500 mt-1">تلقي رسائل بريد إلكتروني حول أحدث العروض والخصومات الخاصة بنا.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0F4C3A]"></div>
                </label>
              </div>
              
              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:border-[#0F4C3A] transition-colors">
                <div>
                  <h4 className="font-bold text-gray-900">النشرة الإخبارية</h4>
                  <p className="text-sm text-gray-500 mt-1">اشترك في النشرة الأسبوعية للحصول على نصائح وتحديثات المتجر.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0F4C3A]"></div>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
