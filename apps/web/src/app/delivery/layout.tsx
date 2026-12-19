import React from "react";
import { DeliveryTourShell } from "@/components/tours/DeliveryTourShell";

export const metadata = {
  title: "بوابة كابتن التوصيل الميداني | MUQTARIN-Cashier",
  description: "شاشة السائق الميداني المتنقلة لإدارة وتأكيد تسليم الطلبات وتحصيل النقدية",
};

export default function DeliveryLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeliveryTourShell>
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-start" dir="rtl">
        <div className="w-full max-w-md min-h-screen bg-slate-950 flex flex-col shadow-2xl relative border-x border-slate-800">
          {children}
        </div>
      </div>
    </DeliveryTourShell>
  );
}
