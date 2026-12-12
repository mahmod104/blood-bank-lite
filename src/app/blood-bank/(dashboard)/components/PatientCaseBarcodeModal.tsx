"use client";

import { useState } from "react";
import { encodeCode128B, formatBloodGroupParts } from "@/lib/barcodeUtils";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export interface PatientCaseLabelData {
  caseNumber: string;       // e.g. REQ-2026-0003
  patientName: string;      // e.g. فهمي نظمي رسمي
  medicalRecordNo?: string; // الرقم الطبي
  nationalId?: string;      // الرقم القومي
  phone?: string;
  bloodGroup?: string;      // O+
  requestedComponent: string; // Packed RBCs
  requestedUnits: number;
  hospitalLocation?: string;
  doctorName?: string;
  createdAt?: string | Date;
}

interface PatientCaseBarcodeModalProps {
  patientCase: PatientCaseLabelData;
  onClose: () => void;
  autoPrintOnOpen?: boolean;
}

export default function PatientCaseBarcodeModal({
  patientCase,
  onClose,
}: PatientCaseBarcodeModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [copies, setCopies] = useState<number>(2);
  const [labelSize, setLabelSize] = useState<"50x30" | "50x25" | "60x40">("50x25");
  const [targetType, setTargetType] = useState<"BOTH" | "TUBE" | "REQUEST">("BOTH");

  const barcodeResult = encodeCode128B(patientCase.caseNumber || "REQ-0000");
  const groupParts = formatBloodGroupParts(patientCase.bloodGroup || "O+");

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=800,height=700");
    if (!printWindow) {
      alert(tx("يرجى السماح بالنوافذ المنبثقة للطباعة", "Please allow pop-ups for printing"));
      return;
    }

    const sizeStyles = {
      "50x30": { width: "50mm", height: "30mm" },
      "50x25": { width: "50mm", height: "25mm" },
      "60x40": { width: "60mm", height: "40mm" },
    }[labelSize];

    let stickersHtml = "";
    for (let c = 0; c < copies; c++) {
      const isTube = c % 2 === 0;
      const stickerTag = targetType === "BOTH" ? (isTube ? (isEn ? "🧪 Patient Sample Tube" : "🧪 أنبوبة عينة المريض (Sample Tube)") : (isEn ? "📋 Request Form" : "📋 ريكويست الطلب (Request Form)")) : targetType === "TUBE" ? (isEn ? "🧪 Patient Sample Tube" : "🧪 أنبوبة عينة المريض") : (isEn ? "📋 Request Form" : "📋 ريكويست الطلب");

      stickersHtml += `
        <div class="label-wrapper">
          <div class="header-tag">${stickerTag}</div>

          <div class="patient-title">
            <span class="patient-name">${patientCase.patientName}</span>
            ${patientCase.medicalRecordNo ? `<span class="mrn">MRN: ${patientCase.medicalRecordNo}</span>` : patientCase.nationalId ? `<span class="mrn">ID: ${patientCase.nationalId}</span>` : ""}
          </div>

          <div class="meta-row">
            <span class="bg-badge" dir="ltr">(${groupParts.letter})${groupParts.sign}</span>
            <span class="comp-badge">${patientCase.requestedComponent} (${patientCase.requestedUnits} ${isEn ? "bag(s)" : "كيس"})</span>
          </div>

          <div class="barcode-container">
            <svg class="barcode-svg" viewBox="0 0 ${barcodeResult.totalWidth} 40" preserveAspectRatio="none">
              ${barcodeResult.bars.map((bar) => `<rect x="${bar.x}" y="0" width="${bar.w}" height="40" fill="#000000"/>`).join("")}
            </svg>
            <div class="barcode-text">*${patientCase.caseNumber}*</div>
          </div>

          <div class="footer-meta">
            <span>${patientCase.hospitalLocation || (isEn ? "Inpatient" : "القسم الداخلي")}</span>
            <span>${new Date(patientCase.createdAt || Date.now()).toLocaleDateString("ar-EG")}</span>
          </div>
        </div>
      `;
    }

    const fullHtml = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="UTF-8">
          <title>${isEn ? "Print Patient Barcode" : "طباعة باركود أنبوبة وطلب المريض"} - ${patientCase.caseNumber}</title>
          <style>
            @page {
              size: ${sizeStyles.width} ${sizeStyles.height};
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
              background: #ffffff;
            }
            .label-wrapper {
              width: ${sizeStyles.width};
              height: ${sizeStyles.height};
              box-sizing: border-box;
              max-height: ${sizeStyles.height};
              padding: ${labelSize === "50x25" ? "1.0mm 2.0mm 0.8mm" : "2mm 2.5mm"};
              display: flex;
              flex-direction: column;
              justifyContent: space-between;
              page-break-after: always;
              overflow: hidden;
              border: 1px dashed #cbd5e1;
            }
            @media print {
              .label-wrapper {
                border: none;
              }
            }
            .header-tag {
              font-size: 6.5pt;
              font-weight: 900;
              background: #0284c7;
              color: #ffffff;
              text-align: center;
              padding: 1px 0;
              border-radius: 2px;
              letter-spacing: 0.3px;
            }
            .patient-title {
              display: flex;
              justifyContent: space-between;
              align-items: center;
              margin-top: 1.5px;
            }
            .patient-name {
              font-size: 8.5pt;
              font-weight: 900;
              color: #000000;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              max-width: 70%;
            }
            .mrn {
              font-size: 7pt;
              font-weight: 800;
              color: #334155;
            }
            .meta-row {
              display: flex;
              justifyContent: space-between;
              align-items: center;
              font-size: 6.8pt;
              margin: 1px 0;
            }
            .bg-badge {
              font-weight: 900;
              background: #000000;
              color: #ffffff;
              padding: 1px 4px;
              border-radius: 2px;
              font-size: 7.5pt;
            }
            .comp-badge {
              font-weight: 800;
              color: #0f172a;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .barcode-container {
              text-align: center;
              margin-top: 1px;
            }
            .barcode-svg {
              width: 90%;
              height: ${labelSize === "50x25" ? "7.0mm" : "11mm"};
              display: block;
              margin: 0 auto;
            }
            .barcode-text {
              font-family: monospace;
              font-size: 8pt;
              font-weight: 900;
              letter-spacing: 1.5px;
              color: #000000;
              margin-top: 0.5px;
            }
            .footer-meta {
              display: flex;
              justifyContent: space-between;
              font-size: 6pt;
              color: #475569;
              font-weight: 700;
              border-top: 0.5px solid #e2e8f0;
              padding-top: 1px;
            }
          </style>
        </head>
        <body>
          ${stickersHtml}
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(fullHtml);
    printWindow.document.close();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "540px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          overflow: "hidden",
          border: "1px solid #cbd5e1",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
            color: "#ffffff",
            padding: "18px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "1.7rem" }}>🏷️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "900" }}>
                {tx("طباعة باركود أنبوبة وطلب المريض", "Print Patient Tube & Request Barcode")}
              </h3>
              <small style={{ color: "#bae6fd", fontSize: "0.8rem", fontWeight: "700" }}>
                {tx("كود الطلب:", "Order Code:")} {patientCase.caseNumber} | {tx("المريض:", "Patient:")} {patientCase.patientName}
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "none",
              color: "#ffffff",
              borderRadius: "50%",
              width: "32px",
              height: "32px",
              cursor: "pointer",
              fontWeight: "bold",
            }}
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: "20px 24px" }}>
          {/* Label Preview Card (What the physical sticker looks like) */}
          <div style={{ marginBottom: "18px" }}>
            <label style={{ display: "block", marginBottom: "8px", fontWeight: "800", fontSize: "0.84rem", color: "#334155" }}>
              {tx("معاينة ملصق الأنبوبة والطلب (Sticker Preview):", "Sticker Preview:")}
            </label>
            <div
              style={{
                background: "#f8fafc",
                border: "2px dashed #0284c7",
                borderRadius: "12px",
                padding: "16px",
                maxWidth: "340px",
                margin: "0 auto",
                boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
                textAlign: "center",
              }}
            >
              <div style={{ background: "#0284c7", color: "white", fontSize: "0.72rem", fontWeight: "900", padding: "2px", borderRadius: "4px", marginBottom: "6px" }}>
                {tx("🧪 عينة توافق المريض (Cross-Match Sample)", "🧪 Cross-Match Sample")}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "900", fontSize: "0.95rem", color: "#0f172a" }}>
                <span>{patientCase.patientName}</span>
                <span style={{ fontSize: "0.76rem", color: "#64748b" }}>MRN: {patientCase.medicalRecordNo || "—"}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 0", fontSize: "0.8rem" }}>
                <span style={{ background: "#be123c", color: "white", padding: "2px 6px", borderRadius: "4px", fontWeight: "900" }}>
                  {tx("فصيلة:", "Group:")} {patientCase.bloodGroup || "O+"}
                </span>
                <span style={{ color: "#0f172a", fontWeight: "700" }}>
                  {patientCase.requestedComponent} ({patientCase.requestedUnits} {tx("كيس", "bags")})
                </span>
              </div>

              {/* Vector Barcode */}
              <div style={{ margin: "8px 0" }}>
                <svg
                  viewBox={`0 0 ${barcodeResult.totalWidth} 40`}
                  style={{ width: "85%", height: "45px", display: "block", margin: "0 auto" }}
                  preserveAspectRatio="none"
                >
                  {barcodeResult.bars.map((bar, i) => (
                    <rect key={i} x={bar.x} y={0} width={bar.w} height={40} fill="#000000" />
                  ))}
                </svg>
                <div style={{ fontFamily: "monospace", fontWeight: "900", fontSize: "0.95rem", color: "#0284c7", letterSpacing: "2px", marginTop: "3px" }}>
                  *{patientCase.caseNumber}*
                </div>
              </div>

              <div style={{ fontSize: "0.72rem", color: "#64748b", borderTop: "1px solid #e2e8f0", paddingTop: "4px", display: "flex", justifyContent: "space-between" }}>
                <span>{patientCase.hospitalLocation || tx("القسم الداخلي", "Inpatient")}</span>
                <span>{new Date().toLocaleDateString("ar-EG")}</span>
              </div>
            </div>
          </div>

          {/* Settings Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "18px" }}>
            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                {tx("عدد النسخ المطبوعة", "Number of Printed Copies")}
              </label>
              <select
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontWeight: "800",
                }}
              >
                <option value={1}>{tx("نسخة واحدة (1)", "1 Copy")}</option>
                <option value={2}>{tx("نسختان (2) [موصى به: أنبوبة + ريكويست]", "2 Copies [Recommended: Tube + Form]")}</option>
                <option value={3}>{tx("3 نسخ", "3 Copies")}</option>
                <option value={4}>{tx("4 نسخ", "4 Copies")}</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                {tx("مقاس الليبل الحراري", "Thermal Label Size")}
              </label>
              <select
                value={labelSize}
                onChange={(e) => setLabelSize(e.target.value as any)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontWeight: "800",
                }}
              >
                <option value="50x30">{tx("50 × 30 مم (قياسي للأنبوبة)", "50 x 30 mm (Standard Tube)")}</option>
                <option value="50x25">{tx("50 × 25 مم (مدمج)", "50 x 25 mm (Compact)")}</option>
                <option value="60x40">{tx("60 × 40 مم (كبير للريكويست)", "60 x 40 mm (Large Form)")}</option>
              </select>
            </div>
          </div>

          {/* Purpose notice */}
          <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "10px", padding: "10px 14px", color: "#166534", fontSize: "0.78rem", fontWeight: "600", display: "flex", alignItems: "center", gap: "8px" }}>
            <span>💡</span>
            <span>{tx("الصق ملصقاً على أنبوبة عينة المريض، وملصقاً على ورقة طلب نقل الدم لسرعة مسحها بالباركود.", "Affix one label to the sample tube, and one to the blood request form for barcode scanning.")}</span>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: "16px 24px", background: "#f8fafc", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "#e2e8f0",
              color: "#334155",
              border: "none",
              padding: "9px 18px",
              borderRadius: "8px",
              fontWeight: "700",
              cursor: "pointer",
            }}
          >{tx("إغلاق", "Close")}</button>

          <button
            type="button"
            onClick={handlePrint}
            style={{
              background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
              color: "#ffffff",
              border: "none",
              padding: "10px 26px",
              borderRadius: "10px",
              fontWeight: "900",
              fontSize: "0.95rem",
              cursor: "pointer",
              boxShadow: "0 4px 14px rgba(2, 132, 199, 0.35)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span>🖨️</span>
            <span>{tx("طباعة الباركود فوراً", "Print Barcode Now")} ({copies} {tx("نسخ", "copies")})</span>
          </button>
        </div>
      </div>
    </div>
  );
}

