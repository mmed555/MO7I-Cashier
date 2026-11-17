"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AccountingIndexPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/accounting/chart-of-accounts");
  }, [router]);

  return (
    <div className="p-12 text-center text-xs text-text-muted">
      جاري التوجيه إلى دليل الحسابات...
    </div>
  );
}
