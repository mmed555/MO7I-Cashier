"use client";

import Link from "next/link";
import PageGuard from "../../../components/PageGuard";

export default function LoginPage() {
  return (
    <PageGuard pageKey="auth_login">
    <div className="bg-[#f9fafb] min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
        <div className="px-8 pt-8 pb-6 text-center">
          <div className="w-16 h-16 bg-primary text-white rounded-2xl flex items-center justify-center text-3xl font-bold mx-auto mb-4">
            🛒
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">تسجيل الدخول</h2>
          <p className="text-sm text-gray-500">مرحباً بك مجدداً في Marketpro</p>
        </div>

        <div className="px-8 pb-8">
          <form className="space-y-6">
            <div>
              <label htmlFor="emailOrPhone" className="block text-sm font-medium text-gray-700 mb-2">البريد الإلكتروني أو رقم الهاتف</label>
              <input 
                id="emailOrPhone" 
                name="emailOrPhone" 
                type="text" 
                required 
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#008e5c] focus:border-[#008e5c] outline-none transition-colors" 
                placeholder="example@email.com / 05xxxxxxxx"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="password" className="block text-sm font-medium text-gray-700">كلمة المرور</label>
                <Link href="/forgot-password" className="text-sm font-bold text-[#008e5c] hover:underline">نسيت كلمة المرور؟</Link>
              </div>
              <input 
                id="password" 
                name="password" 
                type="password" 
                required 
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#008e5c] focus:border-[#008e5c] outline-none transition-colors" 
                placeholder="••••••••"
              />
            </div>

            <button type="submit" className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-lg font-bold text-white bg-[#008e5c] hover:bg-[#0e8c56] focus:outline-none transition-colors">
              دخول
            </button>
          </form>

          <div className="mt-8">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">أو سجل دخول بواسطة</span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button className="w-full inline-flex justify-center py-2 px-4 border border-gray-300 rounded-xl shadow-sm bg-white text-sm font-medium text-gray-500 hover:bg-gray-50">
                <svg className="w-5 h-5 ml-2" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z"/>
                </svg>
                Google
              </button>
              <button className="w-full inline-flex justify-center py-2 px-4 border border-gray-300 rounded-xl shadow-sm bg-white text-sm font-medium text-gray-500 hover:bg-gray-50">
                <svg className="w-5 h-5 ml-2" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.04 2.26-.79 3.59-.76 1.56.09 2.88.69 3.9 1.62-3.13 1.98-2.75 6.07.25 7.64-.67 1.64-1.65 3.32-2.82 3.67zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                </svg>
                Apple
              </button>
            </div>
          </div>
        </div>
        
        <div className="bg-gray-50 px-8 py-6 text-center border-t border-gray-100">
          <p className="text-sm text-gray-600">
            ليس لديك حساب؟ <Link href="/register" className="font-bold text-[#008e5c] hover:underline">سجل الآن مجاناً</Link>
          </p>
        </div>
      </div>
    </div>
    </PageGuard>
  );
}
