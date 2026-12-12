"use client";

import { useState } from "react";
import { encodeCode128B, formatBloodGroupArabic, formatBloodGroupParts } from "@/lib/barcodeUtils";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export interface BarcodeLabelData {
  personName: string; // اسم المريض أو المتبرع
  bloodGroup: string; // فصيلة الدم
  bagNumber: string;  // رقم الكيس
  barcodeCode: string;// كود الباركود المطبوع بالأسفل
  component?: string; // مشتق الدم (اختياري)
  hospitalName?: string; // اسم المستشفى / بنك الدم (اختياري)
  expiryDate?: string; // تاريخ الصلاحية (اختياري)
  labelDate?: string; // تاريخ الملصق / السحب (اختياري)
  medicalRecordNo?: string; // الرقم الطبي (Medical Record No)
  labelStage?: "DONOR_BAG" | "CROSS_MATCH" | "FINAL_ISSUE" | "DIRECT_ISSUE" | "STANDARD"; // مرحلة الباركود وفقاً لوثيقة العميل
}

interface BloodBarcodeModalProps {
  initialData: BarcodeLabelData;
  onClose: () => void;
}

export default function BloodBarcodeModal({ initialData, onClose }: BloodBarcodeModalProps) {
  const { isEn, tx, formatComponent, translateText } = useBloodBankLanguage();
  const todayFormatted = new Date().toLocaleDateString("en-GB");
  // Label Form Data
  const [data, setData] = useState<BarcodeLabelData>({
    personName: initialData.personName !== undefined ? initialData.personName : (isEn ? "Ahmed Mohamed" : "محمد أحمد السيد"),
    bloodGroup: initialData.bloodGroup || "O+",
    bagNumber: initialData.bagNumber || "2644",
    barcodeCode: initialData.barcodeCode || `${initialData.bagNumber || "1429"}/2026`,
    component: initialData.component !== undefined ? initialData.component : "Packed RBCs",
    hospitalName: initialData.hospitalName || (isEn ? "Central Blood Bank" : "بنك الدم المركزي"),
    expiryDate: initialData.expiryDate || "",
    labelDate: initialData.labelDate || todayFormatted,
    medicalRecordNo: initialData.medicalRecordNo || "",
    labelStage: initialData.labelStage || "CROSS_MATCH",
  });

  // Settings
  const [copies, setCopies] = useState<number>(1);
  const [selectedTheme, setSelectedTheme] = useState<"THERMAL" | "ROYAL" | "MODERN">("THERMAL");
  const [labelSize, setLabelSize] = useState<"50x30" | "50x25" | "60x40">("50x25");
  const [layoutStyle, setLayoutStyle] = useState<"STACKED" | "INLINE">("STACKED");
  const [showHospitalHeader, setShowHospitalHeader] = useState<boolean>(false);
  const [showComponent, setShowComponent] = useState<boolean>(true);
  const [showDate, setShowDate] = useState<boolean>(true);

  const isDonorBagOnly = data.labelStage === "DONOR_BAG";

  // Generate real vector Code 128 barcode
  const barcodeResult = encodeCode128B(data.barcodeCode || "000000");

  // Blood group parts (letter e.g. O, B, AB and sign e.g. +, -)
  const groupParts = formatBloodGroupParts(data.bloodGroup);

  // Execute Print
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

    // Generate repeated stickers for copies
    const isCompact = labelSize === "50x25";
    let stickersHtml = "";
    for (let c = 0; c < copies; c++) {
      if (isDonorBagOnly) {
        stickersHtml += `
          <div class="label-wrapper theme-${selectedTheme.toLowerCase()} donor-bag-only">
            ${showHospitalHeader ? `
              <div class="hospital-header">
                <span class="icon">🩸</span>
                <span class="title">${data.hospitalName}</span>
              </div>
            ` : ""}

            <div class="donor-meta-row">
              <span class="donor-bag-badge">${isEn ? "Bag:" : "كيس:"} <strong>${data.bagNumber}</strong></span>
              ${showDate && data.labelDate ? `<span class="donor-date-badge" dir="ltr">${data.labelDate}</span>` : ""}
            </div>

            <div class="barcode-container donor-barcode-container">
              <svg viewBox="0 0 ${barcodeResult.totalWidth} 40" class="barcode-svg donor-barcode-svg" preserveAspectRatio="none">
                ${barcodeResult.bars
                  .map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="40" fill="#000000" />`)
                  .join("")}
              </svg>
              <div class="barcode-code donor-barcode-code">${data.barcodeCode}</div>
            </div>
          </div>
        `;
        continue;
      }

      stickersHtml += `
        <div class="label-wrapper theme-${selectedTheme.toLowerCase()} layout-${layoutStyle.toLowerCase()}">
          ${data.labelStage === "CROSS_MATCH" ? `
            <div class="stage-banner stage-cross">
              ${isEn ? "🔬 CROSS-MATCHING - NOT FOR TRANSFUSION" : "🔬 مرحلة التوافق (CROSS-MATCH) - غير مصرح بالنقل"}
            </div>
          ` : data.labelStage === "FINAL_ISSUE" ? `
            <div class="stage-banner stage-final">
              ${isEn ? "✅ AUTHORIZED TRANSFUSION & ISSUANCE" : "✅ إذن صرف ونقل دم معتمد (ISSUE AUTHORIZED)"}
            </div>
          ` : data.labelStage === "DIRECT_ISSUE" ? `
            <div class="stage-banner stage-direct">
              ${isEn ? "⚡ DIRECT ISSUE - ABO COMPATIBLE" : "⚡ صرف فوري مباشر - مطابقة فصيلية"}
            </div>
          ` : ""}

          ${showHospitalHeader ? `
            <div class="hospital-header">
              <span class="icon">🩸</span>
              <span class="title">${data.hospitalName}</span>
            </div>
          ` : ""}

          <div class="person-row">
            <span class="person-name">${data.personName}</span>
            ${data.medicalRecordNo ? `<span class="person-mrn">(MRN: ${data.medicalRecordNo})</span>` : ""}
          </div>

          ${layoutStyle === "STACKED" ? `
            <div class="field-row blood-row">
              <span class="field-label">${isEn ? "Blood Group:" : "فصيلة الدم:"}</span>
              <span class="blood-group-badge" dir="ltr">
                <span class="bg-letter">(${groupParts.letter})</span><span class="bg-sign">${groupParts.sign}</span>
              </span>
              ${showComponent && data.component ? `<span class="comp-inline">• ${data.component}</span>` : ""}
            </div>

            <div class="field-row bag-row">
              <span class="field-label">${isEn ? "Bag No:" : "رقم الكيس:"}</span>
              <span class="field-val bag-val" dir="ltr">${data.bagNumber}</span>
            </div>
          ` : `
            <div class="info-row">
              <div class="info-item blood-group-box">
                <span class="label">${isEn ? "Blood Group:" : "فصيلة الدم:"}</span>
                <span class="blood-group-badge" dir="ltr">
                  <span class="bg-letter">(${groupParts.letter})</span><span class="bg-sign">${groupParts.sign}</span>
                </span>
              </div>
              <div class="info-item bag-box">
                <span class="label">${isEn ? "Bag No:" : "رقم الكيس:"}</span>
                <span class="val bag-val">${data.bagNumber}</span>
              </div>
            </div>
            ${showComponent && data.component ? `
              <div class="component-row">
                <span class="comp-text">${data.component}</span>
              </div>
            ` : ""}
          `}

          <div class="barcode-container">
            <svg viewBox="0 0 ${barcodeResult.totalWidth} 40" class="barcode-svg" preserveAspectRatio="none">
              ${barcodeResult.bars
                .map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="40" fill="#000000" />`)
                .join("")}
            </svg>
            <div class="barcode-code">${data.barcodeCode}</div>
          </div>
        </div>
      `;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8" />
          <title>${isEn ? "Print Barcode Label" : "طباعة ملصق باركود"} - ${data.bagNumber}</title>
          <style>
            @page {
              size: ${sizeStyles.width} ${sizeStyles.height};
              margin: 0;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cairo", "Tahoma", sans-serif;
            }
            body {
              background: #ffffff;
              width: ${sizeStyles.width};
              margin: 0 auto;
              color: #000000;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .label-wrapper {
              width: ${sizeStyles.width};
              height: ${sizeStyles.height};
              max-height: ${sizeStyles.height};
              padding: ${isCompact ? "0.7mm 1.6mm 0.6mm" : "2.0mm 2.6mm 1.4mm"};
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              page-break-after: always;
              break-after: page;
              overflow: hidden;
              background: #ffffff;
              border: 1px dashed #cccccc;
            }
            .label-wrapper:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            @media print {
              .label-wrapper {
                border: none;
              }
            }

            .stage-banner {
              font-size: ${isCompact ? "4.4pt" : "5.4pt"};
              font-weight: 900;
              text-align: center;
              padding: ${isCompact ? "0.6px 2px" : "1.2px 3px"};
              border-radius: 3px;
              line-height: 1.1;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .stage-cross { background: #fee2e2; color: #991b1b; border: 1px solid #f87171; }
            .stage-final { background: #ecfdf5; color: #065f46; border: 1px solid #34d399; }
            .stage-direct { background: #eff6ff; color: #1e40af; border: 1px solid #60a5fa; }

            .person-row {
              display: flex;
              align-items: baseline;
              justify-content: center;
              gap: 3px;
              white-space: nowrap;
              overflow: hidden;
              line-height: 1.1;
            }
            .person-mrn {
              font-size: ${isCompact ? "5.0pt" : "6.0pt"};
              font-weight: 800;
              color: #000000;
              flex-shrink: 0;
            }

            /* Stacked Layout (Default matching physical photo) */
            .field-row {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 4px;
              margin: 0;
              font-size: ${isCompact ? "5.8pt" : "7.2pt"};
              font-weight: 900;
              color: #000000;
              line-height: 1.05;
              white-space: nowrap;
            }
            .field-label {
              color: #000000;
              font-weight: 900;
            }
            .field-val.bag-val {
              font-weight: 900;
              font-size: ${isCompact ? "6.2pt" : "8.0pt"};
              color: #000000;
            }

            /* Inline Layout */
            .info-row {
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 3px;
              margin: 0;
              font-size: ${isCompact ? "5.6pt" : "6.8pt"};
              font-weight: 800;
              line-height: 1.1;
              white-space: nowrap;
            }
            .info-item {
              display: flex;
              align-items: center;
              gap: 2px;
              white-space: nowrap;
            }
            .info-item .val.bag-val {
              font-weight: 900;
              font-size: ${isCompact ? "6.4pt" : "7.6pt"};
            }

            /* Blood Group Badge: Letter & Sign Locked Together Firmly */
            .blood-group-badge {
              direction: ltr !important;
              unicode-bidi: isolate !important;
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
              white-space: nowrap !important;
              letter-spacing: 0 !important;
              word-spacing: 0 !important;
              font-weight: 900 !important;
              font-size: ${isCompact ? "6.4pt" : "7.6pt"} !important;
              line-height: 1 !important;
              gap: 1px !important;
            }
            .blood-group-badge .bg-letter {
              display: inline-block !important;
            }
            .blood-group-badge .bg-sign {
              display: inline-block !important;
              margin-left: 1px !important;
            }

            /* Themes */
            .theme-royal .hospital-header {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 3px;
              font-size: ${isCompact ? "4.6pt" : "5.6pt"};
              font-weight: 800;
              color: #000;
              border-bottom: 0.5pt solid #000;
              padding-bottom: 1px;
              line-height: 1.1;
            }
            .theme-royal .person-name {
              font-size: ${isCompact ? "6.6pt" : "8.0pt"};
              font-weight: 900;
              line-height: 1.1;
              display: inline-block;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            /* High-contrast thermal theme (matches user photo exactly) */
            .theme-thermal .person-name {
              font-size: ${isCompact ? "6.8pt" : "8.2pt"};
              font-weight: 900;
              display: inline-block;
              line-height: 1.1;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            /* Modern Theme */
            .theme-modern .hospital-header {
              font-size: ${isCompact ? "4.4pt" : "5.4pt"};
              font-weight: 800;
              text-align: center;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              line-height: 1.1;
            }
            .theme-modern .person-name {
              font-size: ${isCompact ? "6.4pt" : "7.6pt"};
              font-weight: 800;
              background: #f0f0f0;
              padding: 0.5px 4px;
              border-radius: 3px;
              display: inline-block;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            /* Component row & inline */
            .comp-inline {
              font-size: ${isCompact ? "5.2pt" : "6.0pt"};
              font-weight: 800;
              color: #000000;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              max-width: ${isCompact ? "26mm" : "32mm"};
            }
            .component-row {
              font-size: ${isCompact ? "5.0pt" : "5.4pt"};
              font-weight: 800;
              text-align: center;
              color: #000000;
              line-height: 1.05;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            /* Barcode */
            .barcode-container {
              text-align: center;
              width: 100%;
              flex-shrink: 0;
            }
            .barcode-svg {
              width: 92%;
              height: ${isCompact ? "9.2mm" : "10.5mm"};
              display: block;
              margin: 0 auto;
            }
            .barcode-code {
              font-family: monospace, Courier, sans-serif;
              font-size: ${isCompact ? "6.0pt" : "8.0pt"};
              font-weight: 900;
              letter-spacing: ${isCompact ? "0.6px" : "1.5px"};
              line-height: 1.02;
              margin-top: 0.5px;
              color: #000000;
            }

            /* Clean Donor Bag-Code-Only Mode */
            .donor-bag-only {
              justify-content: space-evenly !important;
              padding: ${isCompact ? "1.2mm 1.8mm" : "2.2mm 2.6mm"} !important;
            }
            .donor-meta-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              width: 100%;
              padding: 0 2px;
              font-size: ${isCompact ? "6.8pt" : "8.2pt"};
              font-weight: 800;
              color: #000000;
              line-height: 1.1;
            }
            .donor-bag-badge strong {
              font-weight: 900;
              font-size: ${isCompact ? "7.4pt" : "9.0pt"};
            }
            .donor-date-badge {
              font-size: ${isCompact ? "5.8pt" : "7.0pt"};
              font-weight: 700;
              color: #1e293b;
            }
            .donor-barcode-svg {
              width: 96% !important;
              height: ${isCompact ? "9.5mm" : "12.5mm"} !important;
            }
            .donor-barcode-code {
              font-size: ${isCompact ? "7.4pt" : "9.2pt"} !important;
              margin-top: 1.5px !important;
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
    `);
    printWindow.document.close();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.75)",
        backdropFilter: "blur(4px)",
        zIndex: 1300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "880px",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.3)",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "20px 26px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            color: "white",
            borderTopLeftRadius: "20px",
            borderTopRightRadius: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #e11d48, #be123c)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.3rem",
              }}
            >
              🏷️
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.22rem", fontWeight: "800", color: "#ffffff" }}>
                {tx("مصمم وطباعة ملصق باركود بنك الدم (Blood Label Barcode)", "Blood Label Barcode Designer & Printer")}
              </h3>
              <p style={{ margin: "2px 0 0", color: "#94a3b8", fontSize: "0.82rem" }}>
                {tx("توليد باركود فيكتور عالي الدقة يطابق ملصقات المختبر وأكياس الدم مع دعم الطابعات الحرارية (Xprinter/Zebra)", "High-resolution vector barcode generation compliant with lab standards & thermal printers (Xprinter/Zebra)")}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: "rgba(255, 255, 255, 0.1)",
              border: "none",
              color: "#ffffff",
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              fontSize: "1.1rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ✕
          </button>
        </div>

        {/* Content: 2 Columns (Editor on Right, Live Preview on Left) */}
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "24px", padding: "26px", flex: 1 }}>
          {/* Column 1: Live Interactive Preview */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
                <span>👁️</span>
                <span>{tx("المعاينة الحية للملصق (Live Preview)", "Live Sticker Preview")}</span>
              </h4>

              {/* Theme Selector */}
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  onClick={() => setSelectedTheme("THERMAL")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "none",
                    background: selectedTheme === "THERMAL" ? "#0f172a" : "#f1f5f9",
                    color: selectedTheme === "THERMAL" ? "#ffffff" : "#475569",
                    fontSize: "0.78rem",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >{tx("حراري مباشر", "Direct Thermal")}</button>
                <button
                  type="button"
                  onClick={() => setSelectedTheme("ROYAL")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "none",
                    background: selectedTheme === "ROYAL" ? "#be123c" : "#f1f5f9",
                    color: selectedTheme === "ROYAL" ? "#ffffff" : "#475569",
                    fontSize: "0.78rem",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >{tx("طبي أنيق", "Medical Sleek")}</button>
                <button
                  type="button"
                  onClick={() => setSelectedTheme("MODERN")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "none",
                    background: selectedTheme === "MODERN" ? "#2563eb" : "#f1f5f9",
                    color: selectedTheme === "MODERN" ? "#ffffff" : "#475569",
                    fontSize: "0.78rem",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >{tx("عصري", "Modern")}</button>
              </div>
            </div>

            {/* Sticker Preview Box */}
            <div
              style={{
                background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
                borderRadius: "16px",
                border: "2px dashed #cbd5e1",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "240px",
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "8px", fontWeight: "600" }}>
                {tx("مقاس الملصق:", "Label Size:")} {labelSize} {tx("مم (استيكر لاصق)", "mm (adhesive sticker)")}
              </div>

              {/* The Physical Sticker Box */}
              <div
                style={{
                  width: labelSize === "50x25" ? "250px" : labelSize === "60x40" ? "260px" : "240px",
                  minHeight: labelSize === "50x25" ? "125px" : "auto",
                  background: "#ffffff",
                  borderRadius: "8px",
                  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.1), 0 2px 6px rgba(0, 0, 0, 0.05)",
                  border: "1px solid #d1d5db",
                  padding: "14px 16px 10px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  color: "#000000",
                  fontFamily: "Cairo, sans-serif",
                  position: "relative",
                  transition: "all 0.2s ease",
                }}
              >
                {/* Stage Banner in Preview (مطابقة وثيقة العميل) */}
                {!isDonorBagOnly && data.labelStage === "CROSS_MATCH" && (
                  <div style={{ background: "#fee2e2", color: "#991b1b", border: "1px solid #f87171", fontSize: "0.68rem", fontWeight: "900", textAlign: "center", padding: "2px 4px", borderRadius: "4px", marginBottom: "4px" }}>
                    {tx("🔬 مرحلة التوافق (CROSS-MATCHING) - غير مصرح بالنقل", "🔬 Cross-Matching Stage - Not Authorized For Transfusion")}
                  </div>
                )}
                {!isDonorBagOnly && data.labelStage === "FINAL_ISSUE" && (
                  <div style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #34d399", fontSize: "0.68rem", fontWeight: "900", textAlign: "center", padding: "2px 4px", borderRadius: "4px", marginBottom: "4px" }}>
                    {tx("✅ إذن صرف ونقل دم معتمد (ISSUE AUTHORIZED)", "✅ Issue Authorized - Approved For Transfusion")}
                  </div>
                )}
                {!isDonorBagOnly && data.labelStage === "DIRECT_ISSUE" && (
                  <div style={{ background: "#eff6ff", color: "#1e40af", border: "1px solid #60a5fa", fontSize: "0.68rem", fontWeight: "900", textAlign: "center", padding: "2px 4px", borderRadius: "4px", marginBottom: "4px" }}>
                    {tx("⚡ صرف فوري مباشر - مطابقة فصيلية", "⚡ Direct Issue - Group Matching")}
                  </div>
                )}

                {/* Optional Hospital branding */}
                {showHospitalHeader && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "4px",
                      fontSize: "0.68rem",
                      fontWeight: "800",
                      color: selectedTheme === "ROYAL" ? "#be123c" : "#1e293b",
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: "3px",
                      marginBottom: "4px",
                    }}
                  >
                    <span>🩸</span>
                    <span>{data.hospitalName}</span>
                  </div>
                )}

                {isDonorBagOnly ? (
                  <>
                    {/* Clean Donor Bag-Code-Only Preview */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "2px 4px 4px",
                        fontSize: "0.88rem",
                        fontWeight: "800",
                        color: "#0f172a",
                      }}
                    >
                      <span>
                        {tx("كيس:", "Bag:")}{" "}
                        <strong style={{ fontSize: "0.98rem", fontWeight: "900" }}>{data.bagNumber}</strong>
                      </span>
                      {showDate && data.labelDate && (
                        <span dir="ltr" style={{ fontSize: "0.76rem", fontWeight: "700", color: "#475569" }}>
                          {data.labelDate}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Line 1: Person Name & MRN */}
                    <div style={{ textAlign: "center", marginBottom: "4px" }}>
                      <div
                        style={{
                          fontSize: "1rem",
                          fontWeight: "900",
                          color: "#0f172a",
                          lineHeight: 1.25,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {data.personName || tx("اسم المريض / المتبرع", "Patient / Donor Name")}
                      </div>
                      {data.medicalRecordNo && (
                        <div style={{ fontSize: "0.72rem", color: "#475569", fontWeight: "700" }}>
                          {tx("الرقم الطبي:", "Medical No:")} {data.medicalRecordNo}
                        </div>
                      )}
                    </div>

                    {/* Line 2 & 3: Blood Group & Bag Number */}
                    {layoutStyle === "STACKED" ? (
                      <>
                        {/* Line 2: Blood Group + Component inline */}
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", margin: "2px 0", fontSize: "0.86rem", fontWeight: "800", whiteSpace: "nowrap" }}>
                          <span style={{ color: "#0f172a", fontWeight: "800" }}>{tx("فصيلة الدم:", "Blood Group:")}</span>
                          <span
                            dir="ltr"
                            style={{
                              direction: "ltr",
                              unicodeBidi: "isolate",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: "900",
                              fontSize: "0.95rem",
                              color: data.bloodGroup.includes("-") ? "#2563eb" : "#be123c",
                              background: selectedTheme === "ROYAL" ? "rgba(225, 29, 72, 0.08)" : "#f8fafc",
                              border: "1px solid #e2e8f0",
                              padding: "1px 7px",
                              borderRadius: "6px",
                              whiteSpace: "nowrap",
                              gap: "2px",
                            }}
                          >
                            <span>({groupParts.letter})</span>
                            <span style={{ marginLeft: "2px" }}>{groupParts.sign}</span>
                          </span>
                          {showComponent && data.component && (
                            <span style={{ fontSize: "0.74rem", fontWeight: "800", color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              • {data.component}
                            </span>
                          )}
                        </div>

                        {/* Line 3: Bag Number centered on single line */}
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", margin: "2px 0 4px", fontSize: "0.86rem", fontWeight: "800", whiteSpace: "nowrap" }}>
                          <span style={{ color: "#0f172a", fontWeight: "800" }}>{tx("رقم الكيس:", "Bag No:")}</span>
                          <span dir="ltr" style={{ fontWeight: "900", fontSize: "0.95rem", color: "#0f172a" }}>
                            {data.bagNumber}
                          </span>
                        </div>
                      </>
                    ) : (
                      /* Inline layout */
                      <>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          margin: "2px 0 4px",
                          fontSize: "0.85rem",
                          fontWeight: "800",
                          padding: "3px 6px",
                          background: selectedTheme === "ROYAL" ? "rgba(225, 29, 72, 0.05)" : "transparent",
                          borderRadius: "6px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <span style={{ color: "#334155" }}>{tx("فصيلة الدم:", "Blood Group:")}</span>
                          <span
                            dir="ltr"
                            style={{
                              direction: "ltr",
                              unicodeBidi: "isolate",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: "900",
                              fontSize: "0.98rem",
                              color: data.bloodGroup.includes("-") ? "#2563eb" : "#be123c",
                              background: selectedTheme === "ROYAL" ? "rgba(225, 29, 72, 0.12)" : "#f8fafc",
                              padding: "1px 6px",
                              borderRadius: "4px",
                              whiteSpace: "nowrap",
                              gap: "2px",
                            }}
                          >
                            <span>({groupParts.letter})</span>
                            <span style={{ marginLeft: "2px" }}>{groupParts.sign}</span>
                          </span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <span style={{ color: "#334155" }}>{tx("رقم الكيس:", "Bag No:")}</span>
                          <span style={{ fontWeight: "900", fontSize: "1rem", color: "#0f172a" }}>
                            {data.bagNumber}
                          </span>
                        </div>
                      </div>

                      {/* Optional Component Name (only separate row in INLINE mode) */}
                      {showComponent && data.component && (
                        <div style={{ textAlign: "center", fontSize: "0.72rem", color: "#64748b", margin: "-2px 0 2px" }}>
                          {data.component}
                        </div>
                      )}
                      </>
                    )}
                  </>
                )}

                {/* Line 4 & 5: Barcode SVG & Code text */}
                <div style={{ textAlign: "center", marginTop: "2px" }}>
                  <svg
                    viewBox={`0 0 ${barcodeResult.totalWidth} 40`}
                    style={{
                      width: "100%",
                      height: "48px",
                      display: "block",
                      margin: "0 auto",
                    }}
                    preserveAspectRatio="none"
                  >
                    {barcodeResult.bars.map((bar, idx) => (
                      <rect
                        key={idx}
                        x={bar.x}
                        y={0}
                        width={bar.w}
                        height={40}
                        fill="#000000"
                      />
                    ))}
                  </svg>

                  <div
                    style={{
                      fontFamily: "monospace",
                      fontSize: "0.95rem",
                      fontWeight: "900",
                      letterSpacing: "1.5px",
                      color: "#000000",
                      marginTop: "1px",
                    }}
                  >
                    {data.barcodeCode}
                  </div>
                </div>
              </div>
            </div>

            {/* Print Tips */}
            <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "10px", padding: "12px 14px", fontSize: "0.82rem", color: "#065f46" }}>
              <div style={{ fontWeight: "800", marginBottom: "4px" }}>{tx("💡 نصائح الطباعة الحرارية المباشرة:", "💡 Direct Thermal Printing Tips:")}</div>
              <ul style={{ margin: 0, paddingRight: "18px", lineHeight: "1.5" }}>
                <li>{tx("في نافذة الطباعة، اختر مقاس الورق 50 × 30 mm أو المقاس المناسب لطابعتك.", "In print window, choose paper size 50 x 30 mm or your printer size.")}</li>
                <li>{tx("تأكد من جعل الهوامش (Margins: None) لضمان دقة أبعاد الاستيكر.", "Ensure Margins are set to None to guarantee sticker dimensions.")}</li>
                <li>{tx("تم قفل الحرف والرمز لفصيلة الدم بجوار بعضهما لمنع تباعدهما في المعاينة أو الطباعة.", "Blood group letter & sign are locked together to prevent separation in preview or print.")}</li>
              </ul>
            </div>
          </div>

          {/* Column 2: Live Editor Form */}
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
              <span>✏️</span>
              <span>{tx("تعديل بيانات الملصق والطباعة", "Edit Label Data & Print")}</span>
            </h4>

            {/* Layout Style Selector */}
            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                {tx("نمط تخطيط الاستيكر (Label Layout):", "Label Layout:")}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => setLayoutStyle("STACKED")}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: layoutStyle === "STACKED" ? "2px solid #be123c" : "1px solid #cbd5e1",
                    background: layoutStyle === "STACKED" ? "rgba(225, 29, 72, 0.08)" : "#ffffff",
                    color: layoutStyle === "STACKED" ? "#be123c" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("عمودي مطابق للصورة (سطر لكل بيان)", "Vertical standard (one line per field)")}
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutStyle("INLINE")}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: layoutStyle === "INLINE" ? "2px solid #be123c" : "1px solid #cbd5e1",
                    background: layoutStyle === "INLINE" ? "rgba(225, 29, 72, 0.08)" : "#ffffff",
                    color: layoutStyle === "INLINE" ? "#be123c" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("أفقي مدمج (في سطر واحد)", "Horizontal compact (single line)")}
                </button>
              </div>
            </div>

            {/* Label Stage Selector (وثيقة متطلبات العميل: التمييز بين باركود التوافق وباركود الصرف) */}
            <div style={{ background: "#f8fafc", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "800", fontSize: "0.85rem", color: "#0f172a" }}>
                {tx("🏷️ نوع مرحلة الباركود (وفقاً لاشتراطات العميل):", "🏷️ Barcode Stage Type:")}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                <button
                  type="button"
                  onClick={() => setData({ ...data, labelStage: "CROSS_MATCH" })}
                  style={{
                    padding: "7px 8px",
                    borderRadius: "6px",
                    border: data.labelStage === "CROSS_MATCH" ? "2px solid #dc2626" : "1px solid #cbd5e1",
                    background: data.labelStage === "CROSS_MATCH" ? "#fee2e2" : "#ffffff",
                    color: data.labelStage === "CROSS_MATCH" ? "#991b1b" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.76rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("🔬 باركود التوافق (مرحلة 1)", "🔬 Cross-Match Barcode (Stage 1)")}
                </button>
                <button
                  type="button"
                  onClick={() => setData({ ...data, labelStage: "FINAL_ISSUE" })}
                  style={{
                    padding: "7px 8px",
                    borderRadius: "6px",
                    border: data.labelStage === "FINAL_ISSUE" ? "2px solid #059669" : "1px solid #cbd5e1",
                    background: data.labelStage === "FINAL_ISSUE" ? "#ecfdf5" : "#ffffff",
                    color: data.labelStage === "FINAL_ISSUE" ? "#065f46" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.76rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("✅ باركود الصرف الفعلي (مرحلة 2)", "✅ Final Issue Barcode (Stage 2)")}
                </button>
                <button
                  type="button"
                  onClick={() => setData({ ...data, labelStage: "DIRECT_ISSUE" })}
                  style={{
                    padding: "7px 8px",
                    borderRadius: "6px",
                    border: data.labelStage === "DIRECT_ISSUE" ? "2px solid #2563eb" : "1px solid #cbd5e1",
                    background: data.labelStage === "DIRECT_ISSUE" ? "#eff6ff" : "#ffffff",
                    color: data.labelStage === "DIRECT_ISSUE" ? "#1e40af" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.76rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("⚡ صرف مباشر (بلازما/صفائح)", "⚡ Direct Issue (Plasma/Platelets)")}
                </button>
                <button
                  type="button"
                  onClick={() => setData({ ...data, labelStage: "STANDARD" })}
                  style={{
                    padding: "7px 8px",
                    borderRadius: "6px",
                    border: data.labelStage === "STANDARD" ? "2px solid #475569" : "1px solid #cbd5e1",
                    background: data.labelStage === "STANDARD" ? "#f1f5f9" : "#ffffff",
                    color: data.labelStage === "STANDARD" ? "#0f172a" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.76rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("🏷️ استيكر عام للكيس", "🏷️ General Bag Sticker")}
                </button>
                <button
                  type="button"
                  onClick={() => setData({ ...data, labelStage: "DONOR_BAG" })}
                  style={{
                    gridColumn: "1 / -1",
                    padding: "7px 8px",
                    borderRadius: "6px",
                    border: data.labelStage === "DONOR_BAG" ? "2px solid #0f766e" : "1px solid #cbd5e1",
                    background: data.labelStage === "DONOR_BAG" ? "#ccfbf1" : "#ffffff",
                    color: data.labelStage === "DONOR_BAG" ? "#115e59" : "#475569",
                    fontWeight: "800",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("🩸 كود كيس متبرع فقط (بدون اسم أو بيانات متبرع)", "🩸 Donor Bag Code Only (Anonymous)")}
                </button>
              </div>
            </div>

            {isDonorBagOnly ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                    {tx("رقم الكيس: *", "Bag Number: *")}
                  </label>
                  <input
                    type="text"
                    value={data.bagNumber}
                    onChange={(e) => setData({ ...data, bagNumber: e.target.value })}
                    placeholder="1020"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.9rem",
                      fontWeight: "700",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                    {tx("التاريخ (اختياري):", "Date (Optional):")}
                  </label>
                  <input
                    type="text"
                    value={data.labelDate || ""}
                    onChange={(e) => setData({ ...data, labelDate: e.target.value })}
                    placeholder={todayFormatted}
                    dir="ltr"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.9rem",
                      fontWeight: "700",
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
            {/* Medical Record No & Person Name */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("الرقم الطبي (Medical No):", "Medical Record No:")}
                </label>
                <input
                  type="text"
                  value={data.medicalRecordNo || ""}
                  onChange={(e) => setData({ ...data, medicalRecordNo: e.target.value })}
                  placeholder="MRN-10492"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.88rem",
                    fontWeight: "700",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("اسم المريض أو المتبرع: *", "Patient or Donor Name: *")}
                </label>
                <input
                  type="text"
                  value={data.personName}
                  onChange={(e) => setData({ ...data, personName: e.target.value })}
                  placeholder={tx("مثال: حسنه ابراهيم عبد الهادى", "e.g. Hasnaa Ibrahim")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.9rem",
                    fontWeight: "700",
                  }}
                />
              </div>
            </div>

            {/* Blood Component Selector */}
            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                {tx("نوع المشتق / البلازما (Component):", "Component / Plasma Type:")}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "8px" }}>
                <select
                  value={["CRYO", "CSP", "FFP", "FP", "Packed RBCs", "Platelets", "Whole Blood"].includes(data.component || "") ? data.component : "CUSTOM"}
                  onChange={(e) => {
                    if (e.target.value !== "CUSTOM") {
                      setData({ ...data, component: e.target.value });
                      setShowComponent(true);
                    }
                  }}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <option value="CRYO">{tx("CRYO (كرايو - راشح البرودة)", "CRYO (Cryoprecipitate)")}</option>
                  <option value="CSP">{tx("CSP (بلازما مروقة خالية من الكرايو)", "CSP (Cryo-Poor Plasma)")}</option>
                  <option value="FFP">{tx("FFP (بلازما مجمدة طازجة)", "FFP (Fresh Frozen Plasma)")}</option>
                  <option value="FP">{tx("FP (بلازما مجمدة عادية)", "FP (Frozen Plasma)")}</option>
                  <option value="Packed RBCs">{tx("Packed RBCs (كرات دم حمراء مكدسة)", "Packed RBCs (Red Blood Cells)")}</option>
                  <option value="Platelets">{tx("Platelets (صفائح دموية)", "Platelets")}</option>
                  <option value="Whole Blood">{tx("Whole Blood (دم كامل)", "Whole Blood")}</option>
                  <option value="CUSTOM">{tx("تخصيص مشتق آخر...", "Custom component...")}</option>
                </select>
                <input
                  type="text"
                  value={data.component || ""}
                  onChange={(e) => {
                    setData({ ...data, component: e.target.value });
                    setShowComponent(true);
                  }}
                  placeholder={tx("اسم المشتق بالملصق", "Component name on label")}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                  }}
                />
              </div>
            </div>

            {/* Blood Group & Bag Number Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("فصيلة الدم: *", "Blood Group: *")}
                </label>
                <select
                  value={data.bloodGroup}
                  onChange={(e) => setData({ ...data, bloodGroup: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.9rem",
                    fontWeight: "800",
                    color: "#be123c",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => (
                    <option key={g} value={g}>
                      {formatBloodGroupArabic(g)} ({g})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("رقم الكيس: *", "Bag Number: *")}
                </label>
                <input
                  type="text"
                  value={data.bagNumber}
                  onChange={(e) => setData({ ...data, bagNumber: e.target.value })}
                  placeholder="2644"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.9rem",
                    fontWeight: "700",
                  }}
                />
              </div>
            </div>
              </>
            )}

            {/* Barcode Code Input */}
            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                {tx("كود الباركود (الرقم المطبوع بالأسفل): *", "Barcode Code (Number printed below): *")}
              </label>
              <input
                type="text"
                value={data.barcodeCode}
                onChange={(e) => setData({ ...data, barcodeCode: e.target.value })}
                placeholder="1429/2026"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "0.9rem",
                  fontFamily: "monospace",
                  fontWeight: "700",
                }}
              />
            </div>

            {/* Size & Copies */}
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "12px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("مقاس ورق الملصق (Sticker Size):", "Sticker Size:")}
                </label>
                <select
                  value={labelSize}
                  onChange={(e) => setLabelSize(e.target.value as any)}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.85rem",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <option value="50x30">{tx("50 × 30 مم (القياسي الأوسع انتشاراً)", "50 x 30 mm (Standard)")}</option>
                  <option value="50x25">{tx("50 × 25 مم (شريحة حرارية صغيرة)", "50 x 25 mm (Compact)")}</option>
                  <option value="60x40">{tx("60 × 40 مم (كارت دم كبير)", "60 x 40 mm (Large)")}</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                  {tx("عدد النسخ:", "Number of Copies:")}
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 1))}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.9rem",
                    fontWeight: "700",
                    textAlign: "center",
                  }}
                />
              </div>
            </div>

            {/* Toggles */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", background: "#f8fafc", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.85rem", color: "#334155", fontWeight: "600" }}>
                <input
                  type="checkbox"
                  checked={showHospitalHeader}
                  onChange={(e) => setShowHospitalHeader(e.target.checked)}
                />
                <span>{tx("إظهار ترويسة بنك الدم (Central Blood Bank)", "Show Blood Bank Header")}</span>
              </label>

              {isDonorBagOnly ? (
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.85rem", color: "#334155", fontWeight: "600" }}>
                  <input
                    type="checkbox"
                    checked={showDate}
                    onChange={(e) => setShowDate(e.target.checked)}
                  />
                  <span>{tx("إظهار التاريخ على الملصق", "Show Date on Label")}</span>
                </label>
              ) : (
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.85rem", color: "#334155", fontWeight: "600" }}>
                  <input
                    type="checkbox"
                    checked={showComponent}
                    onChange={(e) => setShowComponent(e.target.checked)}
                  />
                  <span>{tx("إظهار نوع المشتق (Component)", "Show Component Type")}</span>
                </label>
              )}
            </div>

            {/* Buttons */}
            <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
              <button
                type="button"
                onClick={handlePrint}
                className="btn btn-primary"
                style={{
                  flex: 1,
                  padding: "12px",
                  borderRadius: "10px",
                  background: "linear-gradient(135deg, #e11d48, #be123c)",
                  border: "none",
                  fontWeight: "800",
                  fontSize: "1rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  boxShadow: "0 6px 18px rgba(225, 29, 72, 0.35)",
                  cursor: "pointer",
                }}
              >
                <span>🖨️</span>
                <span>{tx("طباعة الملصق الآن", "Print Sticker Now")} ({copies} {tx("نسخ", "copies")})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="btn"
                style={{
                  padding: "12px 18px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontWeight: "700",
                  cursor: "pointer",
                }}
              >{tx("إغلاق", "Close")}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
