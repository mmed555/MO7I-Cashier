"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import ProductFamilyWizard from "@/components/products/ProductFamilyWizard";

export default function EditProductFamilyPage() {
  const params = useParams();
  const router = useRouter();
  const familyId = String(params.id ?? "");

  return (
    <div className="space-y-5 pb-24">
      {/* Header matching /admin/products/new */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            aria-label="العودة إلى قائمة الأصناف"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground dark:text-white flex items-center gap-2">
              تعديل عائلة منتجات بخيارات متعددة
            </h2>
            <p className="text-xs text-text-muted dark:text-slate-300 mt-0.5">
              عدّل بيانات العائلة، المحاور والقيم، قواعد التسعير والوحدات، أو مصفوفة الأصناف والباركود بنفس واجهة الإنشاء
            </p>
          </div>
        </div>
      </div>

      <ProductFamilyWizard
        mode="edit"
        familyId={familyId}
        onCancel={() => router.push("/admin/products")}
        onUpdated={() => router.push("/admin/products")}
      />
    </div>
  );
}
