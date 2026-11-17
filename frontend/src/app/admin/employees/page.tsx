"use client";

import { useState } from "react";
import {
  UserCheck,
  Plus,
  Clock,
  Shield,
  KeyRound,
  CheckCircle2,
  Calendar
} from "lucide-react";

export default function EmployeesPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            إدارة الموظفين والكاشيرية والصلاحيات
          </h2>
          <p className="text-xs text-text-muted mt-1">
            تسجيل بيانات الموظفين، تحديد صلاحيات شاشات البيع والمخازن، ومتابعة الورديات
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all">
            <Plus className="w-4 h-4" />
            <span>إضافة موظف جديد</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { name: "محمد أحمد", role: "مدير الفرع", phone: "01055566677", shift: "الوردية الصباحية", active: true },
          { name: "أحمد علي", role: "كاشير رئيسي", phone: "01122233344", shift: "الوردية الصباحية", active: true },
          { name: "سارة محمود", role: "كاشير مسائي", phone: "01233344455", shift: "الوردية المسائية", active: false },
        ].map((emp, i) => (
          <div key={i} className="bg-white p-5 rounded-2xl border border-border shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                  {emp.name.slice(0, 2)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">{emp.name}</h4>
                  <p className="text-xs text-text-muted">{emp.role}</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  emp.active
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-gray-100 text-text-muted"
                }`}
              >
                {emp.active ? "على رأس العمل" : "خارج الوردية"}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-border text-xs space-y-1 text-text-muted">
              <p>الهاتف: <span className="font-mono text-foreground font-semibold">{emp.phone}</span></p>
              <p>الوردية: <span className="text-foreground font-semibold">{emp.shift}</span></p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
