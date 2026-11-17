import Link from "next/link";
import Dropdown from "./Dropdown";

export default function Navbar() {
  return (
    <nav className="bg-white border-b border-gray-100 hidden md:block relative z-40">
      <div className="container mx-auto px-4 flex items-center justify-between">
        <div className="flex items-center gap-6">
          {/* Categories Dropdown */}
          <div className="w-48 border-x border-gray-100 bg-gray-50">
            <Dropdown
              options={[
                { value: "all", label: "جميع الأقسام" },
                { value: "fruits", label: "فواكه وخضروات" },
                { value: "meat", label: "لحوم ودواجن" },
                { value: "dairy", label: "ألبان وأجبان" },
                { value: "bakery", label: "مخبوزات" }
              ]}
              value="all"
              className="w-full"
            />
          </div>

          {/* Nav Links */}
          <ul className="flex items-center gap-8 font-medium text-gray-700">
            <li><Link href="/" className="text-[#008e5c]">الرئيسية</Link></li>
            <li>
              <Link href="#" className="hover:text-[#008e5c] transition-colors flex items-center gap-1">
                المتجر
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </Link>
            </li>
            <li>
              <Link href="#" className="hover:text-[#008e5c] transition-colors flex items-center gap-1">
                الصفحات
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </Link>
            </li>
            <li>
              <Link href="#" className="hover:text-[#008e5c] transition-colors flex items-center gap-1">
                المدونة
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </Link>
            </li>
            <li><Link href="/contact" className="hover:text-[#008e5c] transition-colors">اتصل بنا</Link></li>
          </ul>
        </div>

        {/* Contact Phone */}
        <div className="flex items-center gap-2">
          <div className="text-gray-400">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
          </div>
          <span className="font-bold text-lg text-gray-800">01007708764</span>
        </div>
      </div>
    </nav>
  );
}
