import Link from "next/link";

export default function Footer() {
  return (
    <footer className="bg-[#f9fafb] border-t border-gray-200 pt-16 pb-8 mt-16">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">

          {/* Column 1 */}
          <div>
            <Link href="/" className="flex items-center mb-6">
              <img src="/logo.png" alt="Logo" className="h-14 w-auto object-contain" />
            </Link>
            <p className="text-gray-500 mb-6 leading-relaxed">
              نوفر لك أجود المنتجات الطازجة والسلع الغذائية اليومية مع توصيل سريع وموثوق لضمان راحتك ورضاك.
            </p>
            <div className="flex items-center gap-4">
              <Link href="#" className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">f</Link>
              <Link href="#" className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">t</Link>
              <Link href="#" className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">in</Link>
              <Link href="#" className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#0F4C3A] hover:text-white hover:border-[#0F4C3A] transition-colors">ig</Link>
            </div>
          </div>

          {/* Column 2 */}
          <div>
            <h4 className="text-lg font-bold text-gray-900 mb-6">روابط سريعة</h4>
            <ul className="flex flex-col gap-3 text-gray-500">
              <li><Link href="/about" className="hover:text-[#0F4C3A] transition-colors">من نحن</Link></li>
              <li><Link href="/account/orders" className="hover:text-[#0F4C3A] transition-colors">تتبع طلبك</Link></li>
              <li><Link href="/privacy" className="hover:text-[#0F4C3A] transition-colors">سياسة الخصوصية</Link></li>
              <li><Link href="/terms" className="hover:text-[#0F4C3A] transition-colors">الشروط والأحكام</Link></li>
              <li><Link href="/contact" className="hover:text-[#0F4C3A] transition-colors">اتصل بنا</Link></li>
            </ul>
          </div>

          {/* Column 3 */}
          <div>
            <h4 className="text-lg font-bold text-gray-900 mb-6">الأقسام</h4>
            <ul className="flex flex-col gap-3 text-gray-500">
              <li><Link href="#" className="hover:text-[#0F4C3A] transition-colors">الخضروات والفواكه</Link></li>
              <li><Link href="#" className="hover:text-[#0F4C3A] transition-colors">اللحوم والأسماك</Link></li>
              <li><Link href="#" className="hover:text-[#0F4C3A] transition-colors">الألبان والأجبان</Link></li>
              <li><Link href="#" className="hover:text-[#0F4C3A] transition-colors">المخبوزات</Link></li>
              <li><Link href="#" className="hover:text-[#0F4C3A] transition-colors">المشروبات</Link></li>
            </ul>
          </div>

          {/* Column 4 */}
          <div>
            <h4 className="text-lg font-bold text-gray-900 mb-6">تواصل معنا</h4>
            <ul className="flex flex-col gap-4 text-gray-500">
              <li className="flex items-start gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#0F4C3A] mt-1 flex-shrink-0"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
                <span>مصر - الدقهلية -  المنصورة - السنبلاوين - ميت غريطة</span>
              </li>
              <li className="flex items-start gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#0F4C3A] mt-1 flex-shrink-0"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
                <span>01007708764</span>
              </li>
              <li className="flex items-start gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#0F4C3A] mt-1 flex-shrink-0"><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
                <span>support@marketpro.com</span>
              </li>
            </ul>
          </div>

        </div>

        <div className="border-t border-gray-200 pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-gray-500">
          <p>© 2026 مقترن كاشير (MUQTARIN-Cashier). جميع الحقوق محفوظة.</p>
          <div className="flex items-center gap-4">
            <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Mastercard_2019_logo.svg/1200px-Mastercard_2019_logo.svg.png" alt="Mastercard" className="h-6 object-contain" />
            <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Visa.svg/1200px-Visa.svg.png" alt="Visa" className="h-4 object-contain" />
          </div>
        </div>
      </div>
    </footer>
  );
}
