"use client";

import { Plus, Home, Phone, MapPin, X } from "lucide-react";
import { useState } from "react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function AddressesPage() {
  const {
    customer,
    addCustomerAddress,
    removeCustomerAddress,
    setDefaultAddress,
  } = useStorefront();

  const [showAddForm, setShowAddForm] = useState(false);
  const [label, setLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [details, setDetails] = useState("");

  if (!customer) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !city.trim() || !details.trim()) return;
    addCustomerAddress({
      label: label.trim(),
      phone: phone.trim() || customer.phone,
      city: city.trim(),
      details: details.trim(),
      isDefault: customer.addresses.length === 0,
    });
    setLabel("");
    setPhone("");
    setCity("");
    setDetails("");
    setShowAddForm(false);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6 border-b border-gray-100 pb-4">
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900">دفتر العناوين</h2>
        {!showAddForm && (
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="bg-[#0F4C3A] text-white px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            <span>إضافة عنوان جديد</span>
          </button>
        )}
      </div>

      {showAddForm ? (
        <form onSubmit={handleSave} className="space-y-4 max-w-xl">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <MapPin className="text-[#0F4C3A]" size={20} />
              <span>عنوان جديد</span>
            </h3>
            <button
              type="button"
              aria-label="إغلاق"
              onClick={() => setShowAddForm(false)}
              className="size-10 rounded-xl flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                تسمية العنوان *
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="مثال: المنزل، العمل"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                رقم الجوال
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
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              المدينة *
            </label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="مثال: الرياض"
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              تفاصيل العنوان *
            </label>
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="الحي، الشارع، رقم المبنى..."
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm resize-none"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="submit"
              className="flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
            >
              حفظ العنوان
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="flex-1 bg-white border border-gray-200 text-gray-700 py-3 rounded-xl font-bold text-sm hover:bg-gray-50 transition-colors"
            >
              إلغاء
            </button>
          </div>
        </form>
      ) : customer.addresses.length === 0 ? (
        <div className="py-12 text-center text-gray-500">
          <MapPin className="mx-auto text-gray-300 mb-3" size={40} />
          <p className="text-sm mb-4">لا توجد عناوين محفوظة في حسابك حالياً.</p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="bg-[#0F4C3A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
          >
            إضافة أول عنوان
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {customer.addresses.map((addr) => (
            <div
              key={addr.id}
              className={`rounded-xl p-4 sm:p-5 border ${
                addr.isDefault
                  ? "border-2 border-[#0F4C3A] bg-green-50/30"
                  : "border-gray-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="text-[#0F4C3A] bg-white p-2 rounded-lg border border-gray-100 shrink-0">
                    <Home size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 break-words">{addr.label}</h3>
                    <p className="text-sm text-gray-600 mt-1 break-words">
                      {addr.city}، {addr.details}
                    </p>
                  </div>
                </div>
                {addr.isDefault && (
                  <span className="bg-[#0F4C3A] text-white text-xs font-bold px-2.5 py-1 rounded-md shrink-0">
                    الافتراضي
                  </span>
                )}
              </div>

              {addr.phone && (
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
                  <Phone size={14} />
                  <span dir="ltr">{addr.phone}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3 text-xs font-bold">
                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => setDefaultAddress(addr.id)}
                    className="text-[#0F4C3A] bg-[#ECFDF5] hover:bg-[#0F4C3A] hover:text-white px-3 py-2 rounded-lg transition-colors"
                  >
                    تعيين كافتراضي
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeCustomerAddress(addr.id)}
                  className="text-red-600 bg-red-50 hover:bg-red-600 hover:text-white px-3 py-2 rounded-lg transition-colors"
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
