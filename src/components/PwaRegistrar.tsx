"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PwaRegistrar() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    try {
      if (sessionStorage.getItem("bbl_pwa_dismissed") === "1") {
        setDismissed(true);
      }
    } catch {}

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installPrompt || dismissed) return null;

  const handleInstall = async () => {
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
    } catch {}
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem("bbl_pwa_dismissed", "1");
    } catch {}
  };

  return (
    <div
      dir="rtl"
      style={{
        position: "fixed",
        bottom: "16px",
        left: "16px",
        zIndex: 9999,
        background: "linear-gradient(135deg, #042f2e 0%, #0f766e 100%)",
        color: "#ffffff",
        padding: "10px 14px",
        borderRadius: "12px",
        boxShadow: "0 10px 25px rgba(0,0,0,0.28)",
        border: "1px solid rgba(255,255,255,0.2)",
        display: "flex",
        alignItems: "center",
        gap: "10px",
        fontFamily: "var(--font-cairo), Cairo, sans-serif",
        fontSize: "0.85rem",
      }}
    >
      <span>📲</span>
      <span style={{ fontWeight: 700 }}>تثبيت البرنامج كتطبيق مستقل</span>
      <button
        type="button"
        onClick={handleInstall}
        style={{
          background: "#ffffff",
          color: "#0f766e",
          border: "none",
          borderRadius: "8px",
          padding: "5px 12px",
          fontWeight: 800,
          cursor: "pointer",
          fontSize: "0.8rem",
        }}
      >
        تثبيت الآن
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="إغلاق"
        style={{
          background: "transparent",
          color: "#cbd5e1",
          border: "none",
          cursor: "pointer",
          fontSize: "1rem",
          padding: "0 4px",
        }}
      >
        ✕
      </button>
    </div>
  );
}
