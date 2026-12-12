"use client";

import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export type ConfirmVariant = "info" | "success" | "warning" | "danger";

export interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  message: string;
  subMessage?: string;
  variant?: ConfirmVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const VARIANT_STYLES: Record<
  ConfirmVariant,
  { icon: string; headerBg: string; border: string; btnBg: string; boxBg: string; textColor: string }
> = {
  info: {
    icon: "ℹ️",
    headerBg: "linear-gradient(135deg, #1d4ed8, #1e40af)",
    border: "#bfdbfe",
    btnBg: "linear-gradient(135deg, #2563eb, #1d4ed8)",
    boxBg: "#eff6ff",
    textColor: "#1e3a8a",
  },
  success: {
    icon: "✅",
    headerBg: "linear-gradient(135deg, #059669, #047857)",
    border: "#a7f3d0",
    btnBg: "linear-gradient(135deg, #059669, #047857)",
    boxBg: "#ecfdf5",
    textColor: "#065f46",
  },
  warning: {
    icon: "⚠️",
    headerBg: "linear-gradient(135deg, #d97706, #b45309)",
    border: "#fde68a",
    btnBg: "linear-gradient(135deg, #d97706, #b45309)",
    boxBg: "#fffbeb",
    textColor: "#92400e",
  },
  danger: {
    icon: "🚨",
    headerBg: "linear-gradient(135deg, #dc2626, #991b1b)",
    border: "#fecaca",
    btnBg: "linear-gradient(135deg, #dc2626, #b91c1c)",
    boxBg: "#fef2f2",
    textColor: "#991b1b",
  },
};

export default function ConfirmActionModal({
  open,
  title,
  message,
  subMessage,
  variant = "info",
  confirmLabel,
  cancelLabel,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const { isEn, tx } = useBloodBankLanguage();
  if (!open) return null;

  const st = VARIANT_STYLES[variant];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.72)",
        zIndex: 10050,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        backdropFilter: "blur(3px)",
        direction: isEn ? "ltr" : "rtl",
      }}
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          width: "100%",
          maxWidth: "460px",
          overflow: "hidden",
          boxShadow: "0 25px 50px rgba(0, 0, 0, 0.3)",
          border: `1.5px solid ${st.border}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            background: st.headerBg,
            color: "#ffffff",
            padding: "14px 18px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "800", fontSize: "0.96rem" }}>
            <span style={{ fontSize: "1.15rem" }}>{st.icon}</span>
            <span>{title}</span>
          </div>
          {!loading && (
            <button
              type="button"
              onClick={onCancel}
              style={{
                background: "rgba(255,255,255,0.18)",
                border: "none",
                color: "#ffffff",
                width: "26px",
                height: "26px",
                borderRadius: "6px",
                cursor: "pointer",
                fontWeight: "800",
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: "18px 20px" }}>
          <div
            style={{
              background: st.boxBg,
              border: `1px solid ${st.border}`,
              borderRadius: "10px",
              padding: "12px 14px",
              color: st.textColor,
              fontSize: "0.88rem",
              fontWeight: "700",
              lineHeight: 1.6,
            }}
          >
            {message}
          </div>

          {subMessage && (
            <div style={{ marginTop: "10px", fontSize: "0.78rem", color: "#475569", fontWeight: "600", lineHeight: 1.5 }}>
              {subMessage}
            </div>
          )}

          {/* Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px" }}>
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              style={{
                background: "#f1f5f9",
                color: "#334155",
                border: "1px solid #cbd5e1",
                padding: "8px 18px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.82rem",
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {cancelLabel || tx("إلغاء (لا)", "Cancel (No)")}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              style={{
                background: st.btnBg,
                color: "#ffffff",
                border: "none",
                padding: "8px 22px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.84rem",
                cursor: loading ? "not-allowed" : "pointer",
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                opacity: loading ? 0.75 : 1,
              }}
            >
              {loading ? tx("جاري التنفيذ...", "Processing...") : confirmLabel || tx("نعم، تأكيد (Confirm)", "Yes, Confirm")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
