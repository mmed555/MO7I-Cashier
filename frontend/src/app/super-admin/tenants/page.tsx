"use client";

import { useEffect, useState } from "react";

export default function TenantsPage() {
  const [tenants, setTenants] = useState([]);

  useEffect(() => {
    fetch("http://localhost:8001/api/tenants")
      .then((res) => res.json())
      .then((data) => setTenants(data))
      .catch((err) => console.error(err));
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-foreground">إدارة الشركات والمشتركين</h2>
        <button className="bg-primary text-white px-4 py-2 rounded-[var(--radius)] font-bold hover:bg-primary/90">
          + إضافة شركة جديدة
        </button>
      </div>
      
      <div className="bg-surface rounded-[var(--radius)] shadow-sm border border-border overflow-hidden">
        <table className="w-full text-right">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="p-4 text-sm font-bold text-text-muted">ID</th>
              <th className="p-4 text-sm font-bold text-text-muted">اسم الشركة</th>
              <th className="p-4 text-sm font-bold text-text-muted">الدومين الفرعي</th>
              <th className="p-4 text-sm font-bold text-text-muted">الباقة</th>
              <th className="p-4 text-sm font-bold text-text-muted">الحالة</th>
              <th className="p-4 text-sm font-bold text-text-muted">الإجراءات</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((tenant: any) => (
              <tr key={tenant.id} className="border-b border-border last:border-0 hover:bg-gray-50 transition-colors">
                <td className="p-4 font-medium text-gray-500">#{tenant.id}</td>
                <td className="p-4 font-bold text-primary">{tenant.name}</td>
                <td className="p-4 text-gray-500 font-mono text-sm">{tenant.subdomain}.casher.app</td>
                <td className="p-4">
                  <span className="bg-blue-50 text-blue-600 border border-blue-200 text-xs px-3 py-1 rounded-full font-bold">
                    {tenant.subscription_plan === 'basic' ? 'أساسية' : tenant.subscription_plan}
                  </span>
                </td>
                <td className="p-4">
                  {tenant.is_active ? (
                    <span className="bg-[var(--success-color,#10b981)] text-white text-xs px-3 py-1 rounded-full font-bold">نشط</span>
                  ) : (
                    <span className="bg-[var(--danger-color,#ef4444)] text-white text-xs px-3 py-1 rounded-full font-bold">موقوف</span>
                  )}
                </td>
                <td className="p-4 flex gap-2">
                  <button className="text-sm border border-border px-3 py-1.5 rounded-[var(--radius)] hover:bg-gray-100 font-medium">تعديل</button>
                  <button className="text-sm border border-[var(--danger-color,#ef4444)] text-[var(--danger-color,#ef4444)] px-3 py-1.5 rounded-[var(--radius)] hover:bg-[var(--danger-color,#ef4444)] hover:text-white transition-colors font-medium">إيقاف النظام</button>
                </td>
              </tr>
            ))}
            
            {tenants.length === 0 && (
              <tr>
                <td colSpan={6} className="p-12 text-center text-gray-500">
                  <div className="animate-pulse flex flex-col items-center">
                    <div className="w-12 h-12 border-4 border-gray-200 border-t-primary rounded-full animate-spin mb-4"></div>
                    جاري تحميل بيانات الشركات...
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
