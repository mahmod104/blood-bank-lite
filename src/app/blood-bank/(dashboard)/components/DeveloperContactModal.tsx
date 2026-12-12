"use client";

import { useState } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface DeveloperContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  hwid?: string;
}

export default function DeveloperContactModal({
  isOpen,
  onClose,
  hwid,
}: DeveloperContactModalProps) {
  const { tx, isEn, dir } = useBloodBankLanguage();
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const developerPhone = "01005430209";
  const whatsappUrl = `https://wa.me/201005430209?text=${encodeURIComponent(
    isEn
      ? `Hello Eng. Mahmoud Asran, I would like to inquire about the Blood Bank ERP System${hwid ? ` (HWID: ${hwid})` : ""}`
      : isEn ? `Hello Eng. Mahmoud Asran, I would like to contact you regarding the Blood Bank System${hwid ? ` (Device HWID: ${hwid})` : ""}` : `السلام عليكم م/ محمود عسران، أود التواصل بخصوص منظومة بنك الدم وإدارة الموارد${hwid ? ` (معرف الجهاز: ${hwid})` : ""}`
  )}`;

  const handleCopyPhone = () => {
    navigator.clipboard.writeText(developerPhone);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.7)",
        backdropFilter: "blur(4px)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        direction: dir,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "480px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
          border: "1px solid #e2e8f0",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            color: "white",
            padding: "24px 28px",
            position: "relative",
          }}
        >
          <button
            onClick={onClose}
            style={{
              position: "absolute",
              top: "18px",
              left: isEn ? "auto" : "18px",
              right: isEn ? "18px" : "auto",
              background: "rgba(255, 255, 255, 0.15)",
              border: "none",
              color: "white",
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1rem",
              fontWeight: "bold",
            }}
          >
            ✕
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, #e11d48, #be123c)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.6rem",
                boxShadow: "0 8px 16px rgba(225, 29, 72, 0.35)",
              }}
            >
              👨‍💻
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "800", color: "#ffffff" }}>
                {tx("التواصل مع المطور", "Contact System Architect")}
              </h3>
              <p style={{ margin: "4px 0 0", color: "#94a3b8", fontSize: "0.85rem" }}>
                {tx("الدعم الفني، التحديثات، وتمديد التراخيص المعتمدة", "Technical Support, Updates, and License Renewal")}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div style={{ padding: "24px 28px" }}>
          {/* Developer Identity Card */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "14px",
              padding: "16px 18px",
              marginBottom: "20px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "1.15rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("م / محمود عسران", "Eng. Mahmoud Asran")}
            </div>
            <div style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "600", marginTop: "2px" }}>
              {tx("مهندس ومطور المنظومة (System Architect & Developer)", "System Architect & Senior Developer")}
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {/* WhatsApp Direct */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                padding: "14px 20px",
                background: "#25D366",
                color: "white",
                borderRadius: "12px",
                textDecoration: "none",
                fontWeight: "700",
                fontSize: "0.95rem",
                boxShadow: "0 4px 12px rgba(37, 211, 102, 0.25)",
                transition: "all 0.2s ease",
              }}
            >
              <span style={{ fontSize: "1.3rem" }}>💬</span>
              <span>{tx("محادثة فورية عبر واتساب (WhatsApp)", "Instant WhatsApp Chat")}</span>
            </a>

            {/* Direct Call */}
            <a
              href={`tel:${developerPhone}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                padding: "14px 20px",
                background: "#0284c7",
                color: "white",
                borderRadius: "12px",
                textDecoration: "none",
                fontWeight: "700",
                fontSize: "0.95rem",
                boxShadow: "0 4px 12px rgba(2, 132, 199, 0.25)",
                transition: "all 0.2s ease",
              }}
            >
              <span style={{ fontSize: "1.2rem" }}>📞</span>
              <span>{tx(`اتصال هاتفي مباشر (${developerPhone})`, `Direct Call (${developerPhone})`)}</span>
            </a>

            {/* Copy Phone Number */}
            <button
              onClick={handleCopyPhone}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "12px 20px",
                background: copied ? "#ecfdf5" : "#ffffff",
                border: copied ? "1px solid #10b981" : "1px solid #cbd5e1",
                color: copied ? "#059669" : "#334155",
                borderRadius: "12px",
                fontWeight: "700",
                fontSize: "0.9rem",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              <span>{copied ? "✓" : "📋"}</span>
              <span>
                {copied
                  ? tx("تم نسخ رقم الهاتف بنجاح!", "Phone number copied successfully!")
                  : tx(`نسخ رقم الهاتف (${developerPhone})`, `Copy Phone (${developerPhone})`)}
              </span>
            </button>
          </div>

          {/* Additional Info / HWID Note */}
          <div
            style={{
              marginTop: "20px",
              padding: "12px 14px",
              background: "#eff6ff",
              border: "1px solid #dbeafe",
              borderRadius: "10px",
              fontSize: "0.8rem",
              color: "#1e40af",
              lineHeight: "1.5",
            }}
          >
            💡 <strong>{tx("ملاحظة هامة:", "Important Note:")}</strong>{" "}
            {tx(
              tx("لتجديد أو تمديد الترخيص، يمكنك تزويد المطور بكود معرف الجهاز (HWID) الموجود في صفحة ترخيص المنظومة لاستلام كود التفعيل الفوري.", "To renew or extend your license, provide the developer with your Device HWID from the License page to receive an instant activation key."),
              "To renew or extend your license, provide the developer with the Hardware ID (HWID) shown on the System License page for instant activation."
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: "14px 28px",
            background: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: "8px 20px",
              background: "#e2e8f0",
              border: "none",
              color: "#334155",
              borderRadius: "8px",
              fontWeight: "700",
              fontSize: "0.88rem",
              cursor: "pointer",
            }}
          >
            {tx("إغلاق", "Close")}
          </button>
        </div>
      </div>
    </div>
  );
}
