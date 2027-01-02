import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "خارطة الطريق وبلاغات المنتج | MUQTAREN Cashier",
  description:
    "تابع المقترحات قيد التصويت وخارطة الطريق العامة لمنظومة مقترن كاشير وصوّت على الميزات الأكثر تأثيراً.",
};

export default function PublicFeedbackLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
