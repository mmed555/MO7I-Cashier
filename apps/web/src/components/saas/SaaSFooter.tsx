"use client";

import Link from "next/link";
import { Store, MessageCircle, Phone, Mail, ShieldCheck, Heart } from "lucide-react";

export default function SaaSFooter() {
  return (
    <footer className="bg-slate-950 text-slate-400 font-sans border-t border-slate-800 transition-colors">
      {/* Pre-Footer Final CTA Banner */}
      <div className="bg-gradient-to-r from-emerald-900/90 via-slate-900 to-emerald-950/90 border-b border-emerald-800/40 py-16 px-4">
        <div className="container mx-auto max-w-4xl text-center space-y-6">
          <span className="text-emerald-400 font-bold text-xs uppercase tracking-wider bg-emerald-950 px-3 py-1 rounded-full border border-emerald-800">
            تفعيل فوري خلال دقيقة واحدة
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">
            جاهز لنقل إدارة متجرك إلى المستوى التالي؟
          </h2>
          <p className="text-slate-300 text-base max-w-2xl mx-auto font-medium">
            انضم إلى آلاف التجار الذين اختاروا راحة البال والسرعة الفائقة مع منظومة MO7I-Cashier السحابية.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="#pricing"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base shadow-lg shadow-emerald-500/25 transition-all"
            >
              ابدأ تجربتك المجانية (14 يوماً)
            </a>
            <a
              href="https://wa.me/201000000000"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-base flex items-center justify-center gap-2 border border-slate-700 transition-all"
            >
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <span>محادثة المبيعات عبر الواتساب</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="container mx-auto px-4 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md">
                <Store className="w-5 h-5" />
              </div>
              <span className="text-xl font-black text-white font-tajawal">
                MO7I<span className="text-emerald-500">-Cashier</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-medium max-w-sm">
              المنظومة السحابية المتكاملة الرائدة لإدارة نقاط البيع، المخازن، الفوترة الإلكترونية، والمحاسبة. تعمل أونلاين وأوفلاين على سطح المكتب والويب والموبايل.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>معتمد للفاتورة الإلكترونية وهيئة الزكاة والجمارك ZATCA ومصلحة الضرائب ETA</span>
            </div>
          </div>

          {/* Platforms */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold text-white uppercase tracking-wider">
              التطبيقات والمنصات
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm">
              <li>
                <a href="#platforms" className="hover:text-emerald-400 transition-colors">برنامج سطح المكتب (Windows / Mac)</a>
              </li>
              <li>
                <a href="#platforms" className="hover:text-emerald-400 transition-colors">لوحة التحكم السحابية (Web Cloud)</a>
              </li>
              <li>
                <a href="#platforms" className="hover:text-emerald-400 transition-colors">تطبيق الموبايل (Android / iOS)</a>
              </li>
              <li>
                <a href="#platforms" className="hover:text-emerald-400 transition-colors">محرك الأوفلاين (SQLite SyncQueue)</a>
              </li>
              <li>
                <a href="#platforms" className="hover:text-emerald-400 transition-colors">تعريفات الطابعات وأدراج النقدية</a>
              </li>
            </ul>
          </div>

          {/* Industry Solutions */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold text-white uppercase tracking-wider">
              الحلول والأنشطة
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm">
              <li>
                <a href="#solutions" className="hover:text-emerald-400 transition-colors">المطاعم والكافيهات وشاشات KDS</a>
              </li>
              <li>
                <a href="#solutions" className="hover:text-emerald-400 transition-colors">السوبرماركت ومحلات التموينات</a>
              </li>
              <li>
                <a href="#solutions" className="hover:text-emerald-400 transition-colors">محلات الملابس والتجزئة والأحذية</a>
              </li>
              <li>
                <a href="#solutions" className="hover:text-emerald-400 transition-colors">مراكز الصيانة والخدمات وسندات الضمان</a>
              </li>
              <li>
                <a href="#solutions" className="hover:text-emerald-400 transition-colors">الشركات متعددة الفروع والمستودعات</a>
              </li>
            </ul>
          </div>

          {/* Quick Links & Legal */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold text-white uppercase tracking-wider">
              روابط المنظومة
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm">
              <li>
                <Link href="/admin" className="hover:text-emerald-400 transition-colors">دخول التجار والمدراء</Link>
              </li>
              <li>
                <a href="#pricing" className="hover:text-emerald-400 transition-colors">باقات الأسعار والاشتراكات</a>
              </li>
              <li>
                <Link href="/terms" className="hover:text-emerald-400 transition-colors">الشروط والأحكام</Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-emerald-400 transition-colors">سياسة الخصوصية وسرية البيانات</Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-emerald-400 transition-colors">مركز المساعدة والدعم الفني</Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="mt-14 pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 font-medium">
          <div>
            © {new Date().getFullYear()} منظومة MO7I-Cashier SaaS. جميع الحقوق محفوظة.
          </div>
          <div className="flex items-center gap-1">
            <span>صُنعت بكل</span>
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 inline" />
            <span>لخدمة التجار ورواد الأعمال في الوطن العربي</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
