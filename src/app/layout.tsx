import type { Metadata, Viewport } from "next";
import "./globals.css";

// كل الصفحات تُبنى وقت الطلب (Dynamic) حتى تقرأ البيانات الحية من قاعدة بيانات كل عميل
// بدلاً من تخزينها ثابتة وقت البناء وظهورها فارغة على أجهزة العملاء.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "برنامج دم مصغر — Blood Bank Lite",
  description: "منظومة بنك الدم المصغرة لإدارة الرصيد الحي، الاستقبال، المعامل والمشتقات، والصرف والتوزيع",
  applicationName: "Blood Bank Lite",
  authors: [{ name: "Eng. Mahmoud Asran" }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
