"use client";

import { useEffect, useState } from "react";

export default function PlansPage() {
  const [plans, setPlans] = useState([]);

  useEffect(() => {
    fetch("http://localhost:8001/api/plans")
      .then(res => res.json())
      .then(data => setPlans(data));
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-3xl font-bold text-foreground">منشئ الباقات (Plan Builder)</h2>
          <p className="text-text-muted mt-2 text-lg">قم بإنشاء وتعديل خطط الاشتراك والتحكم بخصائص كل خطة ديناميكياً.</p>
        </div>
        <button className="bg-primary text-white px-6 py-3 rounded-[var(--radius)] font-bold hover:bg-primary/90 transition-all shadow-md">
          + إنشاء باقة جديدة
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {plans.map((plan: any) => (
          <div key={plan.id} className="bg-surface rounded-[var(--radius)] shadow-sm border border-border overflow-hidden flex flex-col hover:shadow-md transition-shadow">
            <div className="p-8 border-b border-border text-center bg-gray-50/50">
              <h3 className="text-2xl font-bold text-primary mb-3">{plan.name}</h3>
              <div className="flex justify-center items-end gap-1">
                <span className="text-5xl font-extrabold text-foreground">${plan.monthly_price}</span>
                <span className="text-text-muted font-bold mb-1">/ شهرياً</span>
              </div>
            </div>
            <div className="p-8 flex-1">
              <ul className="space-y-4 mb-6 text-base text-gray-700">
                <li className="flex items-center gap-3">
                  <span className="text-[var(--success-color,#10b981)] text-xl">✔</span> 
                  <span>الحد الأقصى للموظفين: <strong className="font-bold">{plan.max_employees}</strong></span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="text-[var(--success-color,#10b981)] text-xl">✔</span> 
                  <span>الفروع المسموحة: <strong className="font-bold">{plan.max_branches}</strong></span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="text-[var(--success-color,#10b981)] text-xl">✔</span> 
                  <span>عدد الفواتير: <strong className="font-bold">{plan.max_invoices ? plan.max_invoices : 'لامحدود'}</strong></span>
                </li>
                
                <li className={`flex items-center gap-3 ${plan.features_json?.whatsapp ? '' : 'opacity-40 line-through'}`}>
                  <span className={plan.features_json?.whatsapp ? 'text-[var(--success-color,#10b981)] text-xl' : 'text-[var(--danger-color,#ef4444)] text-xl'}>{plan.features_json?.whatsapp ? '✔' : '✖'}</span> 
                  <span>دعم الواتساب الذكي</span>
                </li>
                <li className={`flex items-center gap-3 ${plan.features_json?.ai ? '' : 'opacity-40 line-through'}`}>
                  <span className={plan.features_json?.ai ? 'text-[var(--success-color,#10b981)] text-xl' : 'text-[var(--danger-color,#ef4444)] text-xl'}>{plan.features_json?.ai ? '✔' : '✖'}</span> 
                  <span>مساعد الذكاء الاصطناعي</span>
                </li>
              </ul>
            </div>
            <div className="p-6 pt-0 mt-auto flex gap-3">
              <button className="flex-1 border-2 border-border py-2.5 rounded-[var(--radius)] font-bold hover:bg-gray-50 transition-colors">تعديل الباقة</button>
              <button className="px-5 border-2 border-[var(--danger-color,#ef4444)] text-[var(--danger-color,#ef4444)] rounded-[var(--radius)] font-bold hover:bg-[var(--danger-color,#ef4444)] hover:text-white transition-colors">حذف</button>
            </div>
          </div>
        ))}

        {plans.length === 0 && (
          <div className="col-span-3 text-center p-16 border-2 border-dashed border-border rounded-[var(--radius)]">
            <p className="text-gray-500 mb-4 text-lg">لا توجد باقات حالياً، يمكنك إنشاء باقتك الأولى.</p>
            <button className="bg-primary/10 text-primary px-6 py-2.5 rounded-[var(--radius)] font-bold">إنشاء باقة</button>
          </div>
        )}
      </div>
    </div>
  );
}
