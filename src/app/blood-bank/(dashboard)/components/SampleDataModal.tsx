"use client";

import { useState } from "react";
import { encodeCode128B } from "@/lib/barcodeUtils";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export interface SampleData {
  sampleNumber: string;
  entryDate: string;
  entryTime: string;
  sampleDate: string;
  sampleTime: string;
  origin: string;
  phlebotomist: string;
}

interface SampleDataModalProps {
  patientCase: any;
  initialSample?: SampleData | null;
  onClose: () => void;
  onSave: (sample: SampleData) => void;
}

export default function SampleDataModal({
  patientCase,
  initialSample,
  onClose,
  onSave,
}: SampleDataModalProps) {
  const { tx, isEn, dir } = useBloodBankLanguage();
  const now = new Date();
  const defaultDate = now.toLocaleDateString("en-CA"); // YYYY-MM-DD
  const defaultTime = now.toTimeString().slice(0, 5); // HH:MM

  const [sampleNumber, setSampleNumber] = useState<string>(
    initialSample?.sampleNumber ||
      Math.floor(2000000 + Math.random() * 900000).toString()
  );
  const [entryDate, setEntryDate] = useState<string>(
    initialSample?.entryDate || defaultDate
  );
  const [entryTime, setEntryTime] = useState<string>(
    initialSample?.entryTime || defaultTime
  );
  const [sampleDate, setSampleDate] = useState<string>(
    initialSample?.sampleDate || defaultDate
  );
  const [sampleTime, setSampleTime] = useState<string>(
    initialSample?.sampleTime || defaultTime
  );
  const [origin, setOrigin] = useState<string>(
    initialSample?.origin || "INTERNAL_CLINIC"
  );
  const [phlebotomist, setPhlebotomist] = useState<string>(
    initialSample?.phlebotomist || (isEn ? "Lab Phlebotomist" : "أخصائي سحب العينات بالمعمل")
  );

  const [isEditing, setIsEditing] = useState(!initialSample);

  // توليد رقم عينة جديد
  const handleGenerateNewNumber = () => {
    const nextNum = Math.floor(2500000 + Math.random() * 90000).toString();
    setSampleNumber(nextNum);
  };

  // طباعة استيكر باركود أنبوبة العينة
  const handlePrintLabel = () => {
    const printWindow = window.open("", "_blank", "width=700,height=500");
    if (!printWindow) {
      alert(tx("يرجى السماح بالنوافذ المنبثقة لطباعة ملصق أنبوبة العينة", "Please allow popups to print sample tube label"));
      return;
    }

    const tubeBarcode = encodeCode128B(sampleNumber);

    const html = `
      <!DOCTYPE html>
      <html lang="${isEn ? "en" : "ar"}" dir="${dir}">
        <head>
          <meta charset="UTF-8">
          <title>${isEn ? "Sample Tube Label" : "ملصق أنبوبة عينة المريض"} - ${sampleNumber}</title>
          <style>
            @page {
              size: 50mm 25mm;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: #ffffff;
            }
            .tube-label {
              width: 50mm;
              height: 25mm;
              box-sizing: border-box;
              padding: 1.5mm 2mm;
              display: flex;
              flex-direction: column;
              justifyContent: space-between;
              overflow: hidden;
            }
            .title-row {
              display: flex;
              justifyContent: space-between;
              align-items: center;
              font-size: 6.5pt;
              font-weight: 800;
              color: #0f172a;
              border-bottom: 0.5px solid #cbd5e1;
              padding-bottom: 1px;
            }
            .patient-name {
              font-size: 7.5pt;
              font-weight: 900;
              color: #000000;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              margin-top: 1px;
            }
            .meta-line {
              display: flex;
              justify-content: space-between;
              font-size: 6pt;
              font-weight: 700;
              color: #334155;
            }
            .barcode-box {
              text-align: center;
              margin: 1px 0;
            }
            .barcode-svg {
              width: 100%;
              height: 24px;
            }
            .code-text {
              font-family: monospace;
              font-size: 6.5pt;
              font-weight: 800;
              letter-spacing: 1px;
              color: #0f172a;
            }
          </style>
        </head>
        <body>
          <div class="tube-label">
            <div class="title-row">
              <span>${isEn ? "Blood Bank - Sample Tube" : "مركز نقل الدم - أنبوبة فحص"}</span>
              <span dir="ltr" style="font-size: 7pt; font-weight: 900; color: #b91c1c;">${patientCase?.bloodGroup || "O+"}</span>
            </div>
            <div class="patient-name">${patientCase?.patientName || (isEn ? "Blood Request Patient" : "مريض طلب دم")}</div>
            <div class="meta-line">
              <span>${isEn ? "Order:" : "طلب:"} ${patientCase?.caseNumber || "REQ-0001"}</span>
              <span>${isEn ? "Date:" : "تاريخ:"} ${sampleDate} ${sampleTime}</span>
            </div>
            <div class="barcode-box">
              <svg class="barcode-svg" viewBox="0 0 ${tubeBarcode.totalWidth} 40" preserveAspectRatio="none">
                ${tubeBarcode.bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="40" fill="#000000"/>`).join("")}
              </svg>
              <div class="code-text">*SAMP-${sampleNumber}*</div>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 600);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleSaveClick = () => {
    if (!sampleNumber.trim()) {
      alert(tx("يرجى إدخال رقم أنبوبة العينة", "Please enter sample tube number"));
      return;
    }
    const data: SampleData = {
      sampleNumber: sampleNumber.trim(),
      entryDate,
      entryTime,
      sampleDate,
      sampleTime,
      origin,
      phlebotomist,
    };
    onSave(data);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        backdropFilter: "blur(3px)",
        direction: dir,
      }}
    >
      <div
        style={{
          backgroundColor: "#f4f4f5",
          width: "100%",
          maxWidth: "600px",
          borderRadius: "14px",
          boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
          border: "2px solid #ef4444",
          overflow: "hidden",
        }}
      >
        {/* Sample Data Window Header */}
        <div
          style={{
            background: "linear-gradient(180deg, #f87171 0%, #ef4444 100%)",
            color: "#ffffff",
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #dc2626",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.1rem" }}>🧪</span>
            <span style={{ fontWeight: "800", fontSize: "0.95rem", letterSpacing: "0.5px" }}>
              {tx("SAMPLE DATA - بيانات أنبوبة العينة", "SAMPLE DATA - Sample Tube Verification")}
            </span>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(0,0,0,0.15)",
              border: "none",
              color: "#ffffff",
              width: "26px",
              height: "26px",
              borderRadius: "4px",
              cursor: "pointer",
              fontWeight: "bold",
            }}
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <div style={{ padding: "24px 28px", backgroundColor: "#fafafa" }}>
          {/* Patient Quick Context */}
          <div
            style={{
              backgroundColor: "#fee2e2",
              border: "1px solid #fca5a5",
              borderRadius: "8px",
              padding: "8px 14px",
              marginBottom: "18px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.85rem",
              color: "#991b1b",
              fontWeight: "700",
            }}
          >
            <span>{tx("المريض:", "Patient:")} {patientCase?.patientName || "—"}</span>
            <span>{tx("الطلب:", "Order:")} {patientCase?.caseNumber || "REQ-0001"}</span>
            <span
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                padding: "2px 8px",
                borderRadius: "6px",
                fontWeight: "900",
              }}
            >
              {patientCase?.bloodGroup || "O+"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {/* Entry Date & Time */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 1fr 1fr",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <label style={{ fontWeight: "800", fontSize: "0.86rem", color: "#374151" }}>
                {tx("تاريخ الإدخال *", "Entry date *")}
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                disabled={!isEditing}
                style={{
                  padding: "6px 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  fontSize: "0.85rem",
                  backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                }}
              />
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "0.82rem", fontWeight: "700", color: "#64748b" }}>{tx("الوقت:", "Time:")}</span>
                <input
                  type="time"
                  value={entryTime}
                  onChange={(e) => setEntryTime(e.target.value)}
                  disabled={!isEditing}
                  style={{
                    padding: "6px 8px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    flex: 1,
                    backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                  }}
                />
              </div>
            </div>

            {/* Sample Number */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 1fr",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <label style={{ fontWeight: "800", fontSize: "0.86rem", color: "#dc2626" }}>
                {tx("رقم العينة *", "Sample number *")}
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={sampleNumber}
                  onChange={(e) => setSampleNumber(e.target.value)}
                  disabled={!isEditing}
                  placeholder="2506687"
                  style={{
                    padding: "7px 12px",
                    border: "2px solid #ef4444",
                    borderRadius: "6px",
                    fontSize: "0.95rem",
                    fontWeight: "800",
                    letterSpacing: "1px",
                    fontFamily: "monospace",
                    flex: 1,
                    backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                  }}
                />
                {isEditing && (
                  <button
                    type="button"
                    onClick={handleGenerateNewNumber}
                    style={{
                      backgroundColor: "#fee2e2",
                      border: "1px solid #f87171",
                      color: "#b91c1c",
                      padding: "4px 12px",
                      borderRadius: "6px",
                      fontSize: "0.8rem",
                      fontWeight: "800",
                      cursor: "pointer",
                    }}
                  >
                    🔄 {tx("توليد", "Generate")}
                  </button>
                )}
              </div>
            </div>

            {/* Sample Date & Time */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 1fr 1fr",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <label style={{ fontWeight: "800", fontSize: "0.86rem", color: "#374151" }}>
                {tx("تاريخ السحب", "Sample date")}
              </label>
              <input
                type="date"
                value={sampleDate}
                onChange={(e) => setSampleDate(e.target.value)}
                disabled={!isEditing}
                style={{
                  padding: "6px 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  fontSize: "0.85rem",
                  backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                }}
              />
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "0.82rem", fontWeight: "700", color: "#64748b" }}>{tx("الوقت:", "Time:")}</span>
                <input
                  type="time"
                  value={sampleTime}
                  onChange={(e) => setSampleTime(e.target.value)}
                  disabled={!isEditing}
                  style={{
                    padding: "6px 8px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    flex: 1,
                    backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                  }}
                />
              </div>
            </div>

            {/* Origin */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 1fr",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <label style={{ fontWeight: "800", fontSize: "0.86rem", color: "#374151" }}>
                {tx("المصدر / جهة السحب", "Origin")}
              </label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                disabled={!isEditing}
                style={{
                  padding: "6px 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  fontSize: "0.85rem",
                  backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                }}
              >
                <option value="INTERNAL_CLINIC">{tx("العيادات الخارجية / الاستقبال (Outpatient)", "Outpatient Clinic / Reception")}</option>
                <option value="INPATIENT_WARD">{tx("الأقسام الداخلية والأجنحة (Inpatient Ward)", "Inpatient Ward")}</option>
                <option value="ICU_CRITICAL">{tx("العناية المركزة (ICU / CCU)", "Intensive Care Unit (ICU / CCU)")}</option>
                <option value="OPERATION_ROOM">{tx("غرفة العمليات الجراحية (OR)", "Operation Room (OR)")}</option>
                <option value="EXTERNAL_HOSPITAL">{tx("مستشفى محول خارجي (External Referral)", "External Referral Hospital")}</option>
              </select>
            </div>

            {/* Phlebotomist */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 1fr",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <label style={{ fontWeight: "800", fontSize: "0.86rem", color: "#374151" }}>
                {tx("ساحب العينة", "Phlebotomist")}
              </label>
              <input
                type="text"
                value={phlebotomist}
                onChange={(e) => setPhlebotomist(e.target.value)}
                disabled={!isEditing}
                placeholder={tx("اسم فني / ساحب العينة", "Phlebotomist Name")}
                style={{
                  padding: "6px 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  fontSize: "0.85rem",
                  backgroundColor: isEditing ? "#ffffff" : "#f1f5f9",
                }}
              />
            </div>
          </div>

          {/* Action Buttons Matching Dolphin Retro Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "8px",
              marginTop: "26px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={handleSaveClick}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 18px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("حفظ (Save)", "Save")}
            </button>

            <button
              type="button"
              onClick={handlePrintLabel}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 18px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("ملصق (Label)", "Label")}
            </button>

            <button
              type="button"
              onClick={handleGenerateNewNumber}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 16px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("رقم جديد (Number)", "Number")}
            </button>

            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 16px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("تعديل (Modify)", "Modify")}
            </button>

            <button
              type="button"
              onClick={() => {
                handleGenerateNewNumber();
                setIsEditing(true);
              }}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 14px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("عينة إضافية (Additional)", "Additional sample")}
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "4px",
                padding: "6px 18px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              }}
            >
              {tx("رجوع (Back)", "Back")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
