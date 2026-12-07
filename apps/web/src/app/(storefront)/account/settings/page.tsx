"use client";

import { User, Mail, Phone, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function SettingsPage() {
  const { customer, updateCustomerProfile } = useStorefront();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!customer) return null;

  const name = draftName ?? customer.name ?? "";
  const email = draftEmail ?? customer.email ?? "";
  const phone = draftPhone ?? customer.phone ?? "";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCustomerProfile({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
    });
    setDraftName(null);
    setDraftEmail(null);
    setDraftPhone(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">
      <h2 className="text-xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">
        إعدادات الحساب الشخصي
      </h2>

      {saved && (
        <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-bold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={18} />
          <span>تم حفظ بياناتك بنجاح.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="max-w-xl space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            الاسم الكامل
          </label>
          <div className="relative">
            <User size={18} className="text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setDraftName(e.target.value)}
              className="w-full pr-10 pl-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail size={18} className="text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setDraftEmail(e.target.value)}
                className="w-full pr-10 pl-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm text-left"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              رقم الجوال
            </label>
            <div className="relative">
              <Phone size={18} className="text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setDraftPhone(e.target.value)}
                className="w-full pr-10 pl-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-sm text-left"
              />
            </div>
          </div>
        </div>

        <div className="pt-4">
          <button
            type="submit"
            className="bg-[#0F4C3A] text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
          >
            حفظ التغييرات
          </button>
        </div>
      </form>
    </div>
  );
}
