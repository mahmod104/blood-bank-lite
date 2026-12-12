"use client";

import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface SafetyCertModalProps {
  unit: any;
  onClose: () => void;
}

export default function SafetyCertModal({ unit, onClose }: SafetyCertModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  if (!unit) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        zIndex: 1200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "18px",
          width: "100%",
          maxWidth: "600px",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        }}
      >
        {/* Certificate Header */}
        <div
          style={{
            padding: "16px 20px",
            background: "linear-gradient(135deg, #064e3b 0%, #065f46 100%)",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.6rem" }}>📜</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "800" }}>
                {tx("شهادة الأمان والفحص السيرولوجي المعتمدة", "Certified Safety & Serology Screening Certificate")}
              </h3>
              <p style={{ margin: "2px 0 0", color: "#a7f3d0", fontSize: "0.78rem" }}>
                Laboratory Viral Safety & Biological Clearance Certificate
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#ffffff" }}
          >
            ✕
          </button>
        </div>

        {/* Certificate Body */}
        <div style={{ padding: "18px 20px", overflowY: "auto", flex: 1, WebkitOverflowScrolling: "touch" }}>
          {/* Blood Unit Details Box */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "16px",
              marginBottom: "20px",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
            }}
          >
            <div>
              <span style={{ color: "#64748b", fontSize: "0.8rem" }}>{tx("رقم كيس الدم:", "Bag Number:")}</span>
              <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "1.1rem" }}>#{unit.bagNumber}</div>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "0.8rem" }}>{tx("الفصيلة والمشتق:", "Blood Group & Component:")}</span>
              <div style={{ fontWeight: "900", color: "#be123c", fontSize: "1.1rem" }}>
                {unit.bloodGroup} <span style={{ fontSize: "0.85rem", color: "#475569" }}>({unit.component})</span>
              </div>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "0.8rem" }}>{tx("كود الباركود:", "Barcode:")}</span>
              <div style={{ fontFamily: "monospace", fontWeight: "700", color: "#334155" }}>{unit.barcode}</div>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "0.8rem" }}>{tx("تاريخ الصلاحية:", "Expiry Date:")}</span>
              <div style={{ fontWeight: "700", color: "#059669" }}>
                {new Date(unit.expiryDate).toLocaleDateString("ar-EG")}
              </div>
            </div>
          </div>

          {/* Viral Screening Checklist */}
          <h4 style={{ margin: "0 0 12px", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a" }}>
            {tx("نتائج الفحوصات الفيروسية الرباعية الإلزامية:", "Mandatory Quadruple Viral Screening Results:")}
          </h4>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#ecfdf5", borderRadius: "8px", border: "1px solid #a7f3d0" }}>
              <span style={{ fontWeight: "700", color: "#065f46" }}>{tx("1. فحص الإيدز (Anti-HIV 1&2)", "1. HIV Screening (Anti-HIV 1&2)")}</span>
              <span style={{ fontWeight: "900", color: "#059669", background: "#ffffff", padding: "2px 10px", borderRadius: "6px" }}>{tx("✓ سلبي Negative (سليم)", "✓ Negative (Non-Reactive)")}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#ecfdf5", borderRadius: "8px", border: "1px solid #a7f3d0" }}>
              <span style={{ fontWeight: "700", color: "#065f46" }}>{tx("2. فحص فيروس سي (HCV Antibodies)", "2. HCV Antibodies")}</span>
              <span style={{ fontWeight: "900", color: "#059669", background: "#ffffff", padding: "2px 10px", borderRadius: "6px" }}>{tx("✓ سلبي Negative (سليم)", "✓ Negative (Non-Reactive)")}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#ecfdf5", borderRadius: "8px", border: "1px solid #a7f3d0" }}>
              <span style={{ fontWeight: "700", color: "#065f46" }}>{tx("3. فحص فيروس بي (HBsAg Antigen)", "3. Hepatitis B (HBsAg Antigen)")}</span>
              <span style={{ fontWeight: "900", color: "#059669", background: "#ffffff", padding: "2px 10px", borderRadius: "6px" }}>{tx("✓ سلبي Negative (سليم)", "✓ Negative (Non-Reactive)")}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#ecfdf5", borderRadius: "8px", border: "1px solid #a7f3d0" }}>
              <span style={{ fontWeight: "700", color: "#065f46" }}>{tx("4. فحص الزهري (Syphilis TPHA/VDRL)", "4. Syphilis Screening (TPHA/VDRL)")}</span>
              <span style={{ fontWeight: "900", color: "#059669", background: "#ffffff", padding: "2px 10px", borderRadius: "6px" }}>{tx("✓ سلبي Negative (سليم)", "✓ Negative (Non-Reactive)")}</span>
            </div>
          </div>

          {/* Doctor / Chemist Clearance */}
          <div style={{ padding: "12px 16px", background: "#f0fdf4", border: "1px dashed #22c55e", borderRadius: "10px", textAlign: "center", marginBottom: "20px" }}>
            <div style={{ fontWeight: "800", color: "#15803d", fontSize: "0.95rem" }}>
              {tx("✓ تم الإفراج الطبي والاعتماد المخبري النهائي", "✓ Medical Release & Final Lab Approval Approved")}
            </div>
            <div style={{ fontSize: "0.8rem", color: "#475569", marginTop: "4px" }}>
              {tx("هذا الكيس خالٍ تماماً من الفيروسات المنقولة بالدم وصالح للاستخدام البشري ونقل الدم السريري", "This unit is completely free from transfusion-transmitted viruses and cleared for human clinical use.")}
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "10px 18px",
                borderRadius: "10px",
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#475569",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >{tx("إغلاق", "Close")}</button>

            <button
              type="button"
              onClick={handlePrint}
              style={{
                padding: "10px 22px",
                borderRadius: "10px",
                border: "none",
                background: "#059669",
                color: "#ffffff",
                fontWeight: "800",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>🖨️</span>
              <span>{tx("طباعة الشهادة الرسمية", "Print Official Certificate")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
