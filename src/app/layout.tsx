import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegistrar from "@/components/PwaRegistrar";

// كل الصفحات تُبنى وقت الطلب (Dynamic) حتى تقرأ البيانات الحية من قاعدة بيانات كل عميل
// بدلاً من تخزينها ثابتة وقت البناء وظهورها فارغة على أجهزة العملاء.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "برنامج دم مصغر — Blood Bank Lite",
  description: "منظومة بنك الدم المصغرة لإدارة الرصيد الحي، الاستقبال، المعامل والمشتقات، والصرف والتوزيع",
  applicationName: "Blood Bank Lite",
  manifest: "/manifest.webmanifest",
  authors: [{ name: "Eng. Mahmoud Asran" }],
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "بنك الدم المصغر",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
