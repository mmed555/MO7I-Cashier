import Link from "next/link";

export default function TopBar() {
  return (
    <div className="bg-[#0D3F31] text-white text-xs sm:text-sm py-2">
      <div className="container mx-auto px-4 flex flex-col sm:flex-row justify-between items-center">
        {/* Right side (Arabic is RTL, so this is visually right) */}
        <div className="flex items-center gap-4 mb-2 sm:mb-0">
          <Link href="#" className="hover:text-gray-200 transition-colors">كن بائعاً</Link>
          <span className="text-white/50">|</span>
          <Link href="#" className="hover:text-gray-200 transition-colors">من نحن</Link>
          <span className="text-white/50">|</span>
          <Link href="#" className="hover:text-gray-200 transition-colors">توصيل مجاني</Link>
          <span className="text-white/50">|</span>
          <Link href="/return-policy" className="hover:text-gray-200 transition-colors">سياسة الإرجاع</Link>
        </div>

        {/* Left side */}
        <div className="flex items-center gap-4">
          <Link href="#" className="hover:text-gray-200 transition-colors flex items-center gap-1">
            <span>مركز المساعدة</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </Link>
          <div className="flex items-center gap-1 cursor-pointer hover:text-gray-200 transition-colors">
            <span>العربية</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </div>
          <div className="flex items-center gap-1 cursor-pointer hover:text-gray-200 transition-colors">
            <span>ج.م</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6-6"/></svg>
          </div>
          <span className="text-white/50">|</span>
          <Link href="/account" className="hover:text-gray-200 transition-colors flex items-center gap-1">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <span>حسابي</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
