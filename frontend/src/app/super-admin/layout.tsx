import Link from "next/link";
import { LayoutDashboard, Users, CreditCard, MessageSquare, Settings, LogOut, Bell, Layers } from "lucide-react";

export default function SuperAdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex h-screen bg-[var(--bg-color,#f9fafb)] overflow-hidden" dir="rtl">
      {/* Sidebar */}
      <aside className="w-72 bg-surface border-l border-border flex flex-col h-full shadow-sm z-10 transition-all">
        <div className="p-6 border-b border-border flex items-center justify-center bg-primary text-white">
          <h1 className="text-3xl font-black tracking-wider">CASHER</h1>
        </div>
        <div className="p-5 bg-gray-50 border-b border-border flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary shadow-inner">
            SA
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">المدير الخارق</p>
            <p className="text-xs text-[var(--success-color,#10b981)] font-bold mt-1 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--success-color,#10b981)] animate-pulse"></span>
              متصل الآن
            </p>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <Link href="/super-admin" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <LayoutDashboard className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>الرئيسية والإحصائيات</span>
          </Link>
          <Link href="/super-admin/tenants" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <Users className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>إدارة المشتركين</span>
          </Link>
          <Link href="/super-admin/plans" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <CreditCard className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>منشئ الباقات</span>
          </Link>
          <Link href="/super-admin/feedbacks" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <MessageSquare className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>مقترحات وشكاوى</span>
          </Link>
          <Link href="/super-admin/pages" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <Layers className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>إدارة صفحات النظام</span>
          </Link>
          <div className="my-4 border-t border-border"></div>
          <Link href="/super-admin/settings" className="group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] text-text-muted hover:bg-primary/10 hover:text-primary font-bold transition-all duration-300">
            <Settings className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>إعدادات النظام والمظهر</span>
          </Link>
        </nav>
        <div className="p-4 border-t border-border bg-gray-50">
          <button className="group flex items-center justify-center gap-2 w-full bg-red-50 text-[var(--danger-color,#ef4444)] px-4 py-3.5 rounded-[var(--radius)] font-bold hover:bg-[var(--danger-color,#ef4444)] hover:text-white transition-all duration-300">
            <LogOut className="w-5 h-5 group-hover:-translate-x-1 transition-transform" /> 
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full relative overflow-hidden bg-[var(--bg-color,#f9fafb)]">
        {/* Navbar */}
        <header className="h-20 bg-surface border-b border-border flex items-center justify-between px-8 shadow-sm">
          <div className="font-bold text-xl text-foreground">إدارة النظام المركزية (SaaS Control)</div>
          <div className="flex items-center gap-6">
            <button className="relative p-2.5 text-text-muted hover:bg-gray-100 hover:text-primary rounded-full transition-colors">
              <Bell className="w-6 h-6 animate-[wiggle_1s_ease-in-out_infinite]" />
              <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-[var(--danger-color,#ef4444)] rounded-full border-2 border-white"></span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 scroll-smooth">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
