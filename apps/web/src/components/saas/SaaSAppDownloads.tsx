"use client";

import { Download, Laptop, Smartphone } from "lucide-react";
import { MotionReveal, UiverseLiveDot } from "./motion-primitives";

/** Soft-update / homepage CDN (ADR 0027). Not the private GitHub repo. */
const CDN_ANDROID_APK =
  "https://releases.muqtaren.com/android/app-release.apk";
const CDN_WINDOWS_SETUP =
  "https://releases.muqtaren.com/windows/muqtaren-cashier-0.1.0-windows-x64-setup.exe";
const CDN_RELEASES_HOME = "https://releases.muqtaren.com/";

const mobileApkUrl =
  process.env.NEXT_PUBLIC_MOBILE_APK_URL?.trim() || CDN_ANDROID_APK;
const desktopSetupUrl =
  process.env.NEXT_PUBLIC_DESKTOP_SETUP_URL?.trim() || CDN_WINDOWS_SETUP;

const downloads = [
  {
    id: "android",
    title: "تطبيق أندرويد",
    description:
      "كاشير متنقل للمناديب والصالة. حمّل ملف APK وثبّته مباشرة على الجهاز.",
    cta: "تحميل APK لأندرويد",
    href: mobileApkUrl,
    icon: Smartphone,
    meta: "Android · APK",
    primary: true,
  },
  {
    id: "windows",
    title: "تطبيق ويندوز",
    description:
      "كاشير سطح المكتب مع طباعة حرارية ودرج نقدية. ثبّت ملف الإعداد على الجهاز.",
    cta: "تحميل إعداد ويندوز",
    href: desktopSetupUrl,
    icon: Laptop,
    meta: "Windows · setup.exe",
    primary: false,
  },
] as const;

export default function SaaSAppDownloads() {
  return (
    <section
      id="downloads"
      aria-labelledby="downloads-heading"
      className="py-16 lg:py-20 bg-[#F8FAFC] border-t border-slate-200/70 text-slate-900"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <MotionReveal>
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-10">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-full">
              <UiverseLiveDot colorClass="bg-[#22C55E]" />
              <span>تطبيقات التاجر</span>
            </span>
            <h2
              id="downloads-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950"
            >
              حمّل تطبيقات نقطة البيع الآن
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              روابط مباشرة لإصدارات أندرويد وويندوز من قناة التحديث على{" "}
              <span dir="ltr" className="font-semibold text-slate-800">
                releases.muqtaren.com
              </span>
              . يمكن تجاوز الروابط عبر متغيرات البيئة عند الحاجة.
            </p>
          </div>
        </MotionReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl mx-auto">
          {downloads.map((item, index) => {
            const Icon = item.icon;
            return (
              <MotionReveal key={item.id} delay={0.06 * (index + 1)}>
                <div className="h-full rounded-3xl bg-white border border-slate-200/80 p-6 sm:p-7 flex flex-col gap-5 shadow-xs hover:border-[#86EFAC]/80 hover:shadow-md transition-all">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#DCFCE7] text-[#0F4C3A] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span
                      className="text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-full"
                      dir="ltr"
                    >
                      {item.meta}
                    </span>
                  </div>

                  <div className="space-y-2 flex-1">
                    <h3 className="text-xl font-extrabold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      item.primary
                        ? "inline-flex items-center justify-center gap-2 w-full rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#081B14] font-extrabold text-sm py-3.5 transition-colors"
                        : "inline-flex items-center justify-center gap-2 w-full rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white font-extrabold text-sm py-3.5 border border-[#22C55E]/30 transition-colors"
                    }
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.cta}</span>
                  </a>
                </div>
              </MotionReveal>
            );
          })}
        </div>

        <MotionReveal delay={0.2}>
          <p className="mt-6 text-center text-xs text-slate-500">
            الإصدارات تُنشر على{" "}
            <a
              href={CDN_RELEASES_HOME}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#0F4C3A] hover:text-[#16A34A] underline-offset-2 hover:underline"
              dir="ltr"
            >
              releases.muqtaren.com
            </a>
            .
          </p>
        </MotionReveal>
      </div>
    </section>
  );
}
