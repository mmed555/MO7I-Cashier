"use client";

import React, { useState } from "react";
import { Compass } from "lucide-react";
import { TourProvider } from "@/components/tours/TourProvider";
import { TourPromptBanner } from "@/components/tours/TourLauncher";
import { HelpCenterModal } from "@/components/tours/HelpCenterModal";

function DeliveryHelpFloatingButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-tour="header-help-trigger"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 start-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 py-2.5 text-xs font-extrabold shadow-lg shadow-[#0F4C3A]/30 border border-[#F6C667]/50 transition-all active:scale-95 cursor-pointer print:hidden"
        title="مركز المساعدة والجولة التفاعلية"
      >
        <Compass className="size-4 text-[#F6C667]" />
        <span>المساعدة والجولة</span>
      </button>

      <HelpCenterModal
        isOpen={open}
        onClose={() => setOpen(false)}
        initialMode="hub"
      />
    </>
  );
}

export function DeliveryTourShell({ children }: { children: React.ReactNode }) {
  return (
    <TourProvider>
      {children}
      <TourPromptBanner />
      <DeliveryHelpFloatingButton />
    </TourProvider>
  );
}
