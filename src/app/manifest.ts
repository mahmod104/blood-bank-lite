import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "برنامج دم مصغر — Blood Bank Lite",
    short_name: "بنك الدم المصغر",
    description: "منظومة بنك الدم المصغرة لإدارة الرصيد الحي، الاستقبال، المعامل والمشتقات، والصرف والتوزيع",
    start_url: "/blood-bank-lite",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#042f2e",
    theme_color: "#0f766e",
    dir: "rtl",
    lang: "ar",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
