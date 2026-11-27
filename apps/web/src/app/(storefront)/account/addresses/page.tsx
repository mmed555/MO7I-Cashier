"use client";

import { Plus, Home, Building2, Map as MapIcon, Phone, MapPin, X } from "lucide-react";
import { useState } from "react";
import Dropdown from "@/components/Dropdown";

export default function AddressesPage() {
  const [showAddForm, setShowAddForm] = useState(false);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 relative overflow-hidden">
      <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
        <h2 className="text-2xl font-bold text-gray-900">دفتر العناوين</h2>
        {!showAddForm && (
          <button 
            onClick={() => setShowAddForm(true)}
            className="bg-[#0F4C3A] text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            <span>إضافة عنوان جديد</span>
          </button>
        )}
      </div>

      {showAddForm ? (
        <div className="animate-in fade-in slide-in-from-bottom-4">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <MapPin className="text-[#0F4C3A]" />
              إضافة عنوان جديد
            </h3>
            <button onClick={() => setShowAddForm(false)} className="text-gray-400 hover:text-red-500 bg-gray-50 hover:bg-red-50 rounded-full p-2 transition-colors">
              <X size={20} />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Form */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">اسم العنوان</label>
                  <input type="text" placeholder="مثال: المنزل، العمل" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">رقم الجوال</label>
                  <input type="tel" placeholder="05xxxxxxxx" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors text-left" dir="ltr" />
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">المدينة</label>
                <div className="w-full bg-gray-50 border border-gray-200 rounded-xl focus-within:border-[#0F4C3A] transition-colors">
                  <Dropdown 
                    options={[
                      { value: "riyadh", label: "الرياض" },
                      { value: "jeddah", label: "جدة" },
                      { value: "dammam", label: "الدمام" }
                    ]}
                    value="riyadh"
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">تفاصيل العنوان</label>
                <textarea rows={3} placeholder="اسم الشارع، رقم المبنى، الدور..." className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors resize-none"></textarea>
              </div>

              <div className="pt-4 flex gap-4">
                <button className="flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl font-bold hover:bg-[#0D3F31] transition-colors shadow-sm">
                  حفظ العنوان
                </button>
                <button onClick={() => setShowAddForm(false)} className="flex-1 bg-white border border-gray-200 text-gray-700 py-3 rounded-xl font-bold hover:bg-gray-50 transition-colors">
                  إلغاء
                </button>
              </div>
            </div>

            {/* Map Placeholder */}
            <div className="bg-gray-100 rounded-2xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center min-h-[300px] text-gray-400 relative overflow-hidden group cursor-pointer hover:border-[#0F4C3A] hover:text-[#0F4C3A] transition-colors">
              <MapIcon size={48} className="mb-4 opacity-50 group-hover:scale-110 transition-transform" />
              <p className="font-bold text-lg">اختر من الخريطة</p>
              <p className="text-sm mt-2 opacity-70">لتحديد موقعك بدقة أكثر</p>
              <div className="absolute inset-0 bg-[#0F4C3A]/5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <button className="bg-white text-[#0F4C3A] font-bold px-6 py-2 rounded-full shadow-md">فتح الخريطة</button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in">
          {/* Address Card 1 */}
          <div className="border-2 border-[#0F4C3A] rounded-xl p-6 relative bg-green-50/30">
            <span className="absolute top-4 left-4 bg-[#0F4C3A] text-white text-xs font-bold px-2 py-1 rounded-md">الافتراضي</span>
            
            <div className="flex items-start gap-4 mb-4">
              <div className="text-[#0F4C3A] mt-1 bg-white p-2 rounded-lg border border-green-100 shadow-sm"><Home size={24} /></div>
              <div>
                <h3 className="font-bold text-gray-900 text-lg">المنزل</h3>
                <p className="text-sm text-gray-600 mt-1 line-clamp-2">السعودية، الرياض، حي الياسمين، شارع أنس بن مالك، مبنى رقم 12، شقة 4</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
              <Phone size={16} />
              <span>0512345678</span>
            </div>
            
            <div className="flex gap-2 border-t border-gray-200 pt-4">
              <button className="text-blue-600 hover:underline text-sm font-bold">تعديل</button>
              <button className="text-red-600 hover:underline text-sm font-bold border-r border-gray-300 pr-2">حذف</button>
            </div>
          </div>

          {/* Address Card 2 */}
          <div className="border border-gray-200 rounded-xl p-6 relative hover:border-gray-300 transition-colors">
            <div className="flex items-start gap-4 mb-4">
              <div className="text-gray-400 mt-1 bg-gray-50 p-2 rounded-lg border border-gray-100"><Building2 size={24} /></div>
              <div>
                <h3 className="font-bold text-gray-900 text-lg">العمل</h3>
                <p className="text-sm text-gray-600 mt-1 line-clamp-2">السعودية، الرياض، حي العليا، برج المملكة، الدور 25، مكتب 2501</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
              <Phone size={16} />
              <span>0598765432</span>
            </div>
            
            <div className="flex gap-2 border-t border-gray-100 pt-4">
              <button className="text-gray-500 hover:underline text-sm font-bold">تعيين كافتراضي</button>
              <button className="text-blue-600 hover:underline text-sm font-bold border-r border-gray-200 pr-2">تعديل</button>
              <button className="text-red-600 hover:underline text-sm font-bold border-r border-gray-200 pr-2">حذف</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
