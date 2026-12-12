"use client";

import { encodeCode128B, formatBloodGroupParts } from "@/lib/barcodeUtils";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface BloodComponentOrderPrintModalProps {
  patientCase: any;
  clinicalData?: any;
  onClose: () => void;
}

export default function BloodComponentOrderPrintModal({
  patientCase,
  clinicalData = {},
  onClose,
}: BloodComponentOrderPrintModalProps) {
  const { tx, formatComponent, isEn, dir } = useBloodBankLanguage();
  const reqBarcode = encodeCode128B(patientCase?.caseNumber || "REQ-2026-0001");
  const sampleNum = clinicalData?.sample?.sampleNumber || patientCase?.notes?.match(/SAMP-(\d+)/)?.[1] || "2506687";
  const tubeBarcode = encodeCode128B(sampleNum);
  const groupParts = formatBloodGroupParts(patientCase?.bloodGroup || "O+");

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        zIndex: 2500,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          width: "100%",
          maxWidth: "880px",
          borderRadius: "14px",
          boxShadow: "0 25px 60px rgba(0,0,0,0.3)",
          overflow: "hidden",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Top Control Bar (Hidden on print) */}
        <div
          className="no-print"
          style={{
            padding: "12px 20px",
            background: "#0f172a",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>🖨️</span>
            <span style={{ fontWeight: "800", fontSize: "0.95rem" }}>
              {tx("معاينة طباعة استمارة طلب نقل الدم الرسمية", "Print Preview - Blood Component Transfusion Order Form")}
            </span>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={handlePrint}
              style={{
                backgroundColor: "#e11d48",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "6px 16px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>🖨️</span>
              <span>{tx("طباعة فورية", "Print Now")}</span>
            </button>
            <button
              onClick={onClose}
              style={{
                backgroundColor: "#334155",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "6px 14px",
                fontWeight: "700",
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              {tx("إغلاق", "Close")}
            </button>
          </div>
        </div>

        {/* Printable Paper Area */}
        <div
          id="printable-blood-order"
          dir={dir}
          style={{
            padding: "24px 32px",
            overflowY: "auto",
            backgroundColor: "#ffffff",
            color: "#0f172a",
            fontFamily: "Tahoma, Arial, sans-serif",
            fontSize: "12px",
            lineHeight: 1.4,
          }}
        >
          <style>{`
            @media print {
              .no-print { display: none !important; }
              body { background: #fff !important; }
              #printable-blood-order { padding: 0 !important; width: 100% !important; }
            }
          `}</style>

          {/* Official Ministry Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "2px solid #0f172a",
              paddingBottom: "10px",
              marginBottom: "12px",
            }}
          >
            <div style={{ textAlign: isEn ? "left" : "right" }}>
              <div style={{ fontSize: "13px", fontWeight: "900" }}>
                {tx("منظومة بنك الدم المركزي والمشتقات", "Central Blood Bank & Components System")}
              </div>
              <div style={{ fontSize: "11px", fontWeight: "700", color: "#475569" }}>
                {tx("إدارة خدمات نقل الدم — السجل الطبي المعتمد", "Blood Transfusion Service Administration — Official Medical Record")}
              </div>
              <div style={{ fontSize: "12px", fontWeight: "900", color: "#b91c1c", marginTop: "2px" }}>
                {tx("نموذج طلب وصرف مشتقات الدم", "Blood Component Order & Dispense Voucher")}
              </div>
              <div style={{ fontSize: "9px", color: "#64748b" }}>CENTRAL BLOOD BANK SYSTEM | Component Order Form</div>
            </div>

            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  border: "2px solid #b91c1c",
                  borderRadius: "8px",
                  padding: "4px 14px",
                  backgroundColor: "#fef2f2",
                }}
              >
                <div style={{ fontSize: "13px", fontWeight: "900", color: "#b91c1c" }}>
                  {tx("استمارة وطلب نقل دم ومشتقاته", "Blood Transfusion & Component Request")}
                </div>
                <div style={{ fontSize: "10px", fontWeight: "800", color: "#475569" }}>
                  BLOOD COMPONENT ORDER
                </div>
              </div>
            </div>

            <div style={{ textAlign: isEn ? "right" : "left" }}>
              {/* Order Barcode */}
              <svg width="130" height="34" viewBox={`0 0 ${reqBarcode.totalWidth} 40`} preserveAspectRatio="none">
                {reqBarcode.bars.map((b, i) => (
                  <rect key={i} x={b.x} y={0} width={b.w} height="40" fill="#000000" />
                ))}
              </svg>
              <div style={{ fontSize: "9px", fontFamily: "monospace", fontWeight: "800", textAlign: "center" }}>
                *{patientCase?.caseNumber}*
              </div>
            </div>
          </div>

          {/* Emergency Priority Alert Strip */}
          <div
            style={{
              backgroundColor: patientCase?.priority === "EMERGENCY" ? "#fee2e2" : "#f1f5f9",
              border: `1px solid ${patientCase?.priority === "EMERGENCY" ? "#f87171" : "#cbd5e1"}`,
              padding: "6px 12px",
              borderRadius: "6px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "12px",
              fontWeight: "800",
              fontSize: "11px",
            }}
          >
            <span>
              {tx("درجة الأولوية:", "Priority Level:")}{" "}
              <strong style={{ color: patientCase?.priority === "EMERGENCY" ? "#dc2626" : "#0284c7" }}>
                {patientCase?.priority === "EMERGENCY"
                  ? tx("🚨 طوارئ قصوى (STAT / IMMEDIATE)", "🚨 STAT / Emergency Immediate")
                  : patientCase?.priority === "URGENT"
                  ? tx("⚡ عاجل (URGENT)", "⚡ Urgent")
                  : tx("⏳ روتيني / 24 ساعة (ROUTINE)", "⏳ Routine (24 Hours)")}
              </strong>
            </span>
            <span>
              {tx("تاريخ الطلب:", "Order Date:")}{" "}
              {patientCase?.createdAt
                ? new Date(patientCase.createdAt).toLocaleDateString(isEn ? "en-US" : "ar-EG")
                : "—"}
            </span>
            <span>
              {tx("المعاملة المالية:", "Financial Action:")}{" "}
              {patientCase?.financialAction === "INSURANCE"
                ? tx("تأمين صحي (INSURANCE)", "Insurance")
                : patientCase?.financialAction === "FREE"
                ? tx("مجاني (FREE)", "Free")
                : tx("نقدي (CASH)", "Cash")}
            </span>
          </div>

          {/* Section 1: Patient Demographics */}
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", border: "1px solid #cbd5e1" }}>
            <tbody>
              <tr style={{ backgroundColor: "#f8fafc" }}>
                <td colSpan={4} style={{ padding: "5px 10px", fontWeight: "900", borderBottom: "1px solid #cbd5e1", color: "#1e293b" }}>
                  {tx("أولاً: بيانات الحالة والمريض (Patient Demographics)", "1. Patient Demographics & Ward Information")}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", width: "20%", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("اسم المريض رباعياً:", "Patient Full Name:")}
                </td>
                <td style={{ padding: "6px 8px", width: "30%", fontWeight: "900", borderBottom: "1px solid #e2e8f0" }}>
                  {patientCase?.patientName}
                </td>
                <td style={{ padding: "6px 8px", width: "20%", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("الرقم القومي (Civil ID):", "Civil ID / National ID:")}
                </td>
                <td style={{ padding: "6px 8px", width: "30%", fontWeight: "800", fontFamily: "monospace", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.civilId || patientCase?.nationalId || "—"}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("رقم الملف الطبي (MRN):", "Medical Record No. (MRN):")}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "800", borderBottom: "1px solid #e2e8f0" }}>
                  {patientCase?.medicalRecordNo || "—"}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("رقم التأمين الصحي:", "Insurance No:")}
                </td>
                <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.healthInsuranceNo || "—"}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("السن / الجنس:", "Age / Gender:")}
                </td>
                <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.age ? `${clinicalData.age} ${tx("سنة", "Yrs")}` : "—"} / {clinicalData?.gender === "FEMALE" ? tx("أنثى", "Female") : tx("ذكر", "Male")}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("فصيلة دم المريض المسجلة:", "Recorded ABO/Rh Group:")}
                </td>
                <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "14px", fontWeight: "900", color: "#b91c1c" }} dir="ltr">
                    ({groupParts.letter}){groupParts.sign}
                  </span>
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", fontWeight: "700" }}>
                  {tx("المستشفى / القسم / العنبر:", "Hospital / Ward / Location:")}
                </td>
                <td style={{ padding: "6px 8px" }}>
                  {clinicalData?.ward || patientCase?.hospitalLocation || tx("القسم الداخلي", "Inpatient Ward")}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "700" }}>
                  {tx("الطبيب المعالج (Physician):", "Treating Physician:")}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "800" }}>
                  {patientCase?.doctorName || "—"}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Section 2: Clinical Assessment & History */}
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", border: "1px solid #cbd5e1" }}>
            <tbody>
              <tr style={{ backgroundColor: "#f8fafc" }}>
                <td colSpan={4} style={{ padding: "5px 10px", fontWeight: "900", borderBottom: "1px solid #cbd5e1", color: "#1e293b" }}>
                  {tx("ثانياً: التقييم السريري والتاريخ الطبي (Clinical Assessment & Transfusion History)", "2. Clinical Assessment & Transfusion History")}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", width: "20%", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("التشخيص الطبي (Diagnosis):", "Clinical Diagnosis:")}
                </td>
                <td style={{ padding: "6px 8px", width: "30%", fontWeight: "800", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.diagnosis || tx("فقر دم حاد / نزيف جراحي", "Acute Anemia / Surgical Hemorrhage")}
                </td>
                <td style={{ padding: "6px 8px", width: "20%", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("دواعي نقل الدم (Indication):", "Transfusion Indication:")}
                </td>
                <td style={{ padding: "6px 8px", width: "30%", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.indication || tx("رفع مستوى الهيموجلوبين", "Elevate Hemoglobin Level")}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("تاريخ نقل دم سابق:", "Previous Transfusions:")}
                </td>
                <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.transfusions === "PREVIOUS"
                    ? tx("⚠️ نعم - نقل دم سابقاً", "⚠️ Yes - Previously Transfused")
                    : tx("لا يوجد / غير معروف", "None / Unknown")}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "700", borderBottom: "1px solid #e2e8f0" }}>
                  {tx("تاريخ الحمل (للإناث):", "Pregnancy History (Females):")}
                </td>
                <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                  {clinicalData?.pregnancies || tx("لا ينطبق / لم يحدث", "N/A / None")}
                </td>
              </tr>
              <tr>
                <td style={{ padding: "6px 8px", fontWeight: "700" }}>
                  {tx("العملية الجراحية المقررة:", "Scheduled Surgery:")}
                </td>
                <td style={{ padding: "6px 8px" }}>
                  {clinicalData?.surgeryType || "—"}
                </td>
                <td style={{ padding: "6px 8px", fontWeight: "700" }}>
                  {tx("ملاحظات سريرية:", "Clinical Remarks:")}
                </td>
                <td style={{ padding: "6px 8px" }}>
                  {clinicalData?.remarks || patientCase?.notes || "—"}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Section 3: Requested Blood Component */}
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", border: "1px solid #cbd5e1" }}>
            <thead>
              <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid #cbd5e1" }}>
                <th style={{ padding: "6px 10px", textAlign: isEn ? "left" : "right" }}>
                  {tx("نوع المشتق المطلوب (Component)", "Requested Component Type")}
                </th>
                <th style={{ padding: "6px 10px", textAlign: "center" }}>
                  {tx("الكمية المطلوبة", "Requested Units")}
                </th>
                <th style={{ padding: "6px 10px", textAlign: "center" }}>
                  {tx("تاريخ وتوقيت الاحتياج", "Required Date & Time")}
                </th>
                <th style={{ padding: "6px 10px", textAlign: "center" }}>
                  {tx("الفصيلة البديلة المسموحة", "Compatible Substitute")}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: "8px 10px", fontWeight: "800", color: "#b91c1c" }}>
                  {formatComponent(patientCase?.requestedComponent)}
                </td>
                <td style={{ padding: "8px 10px", textAlign: "center", fontWeight: "900", fontSize: "14px" }}>
                  {patientCase?.requestedUnits} {tx("كيس", "Units")}
                </td>
                <td style={{ padding: "8px 10px", textAlign: "center" }}>
                  {clinicalData?.expectedDate || tx("فوري عند الطلب", "Immediate upon order")} {clinicalData?.expectedTime || ""}
                </td>
                <td style={{ padding: "8px 10px", textAlign: "center", fontSize: "11px", color: "#475569" }}>
                  {tx("وفقاً لقواعد التوافق المعتمدة", "Per approved compatibility rules")}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Section 4: Sample Data & Tube Barcode */}
          <div
            style={{
              border: "1px dashed #0284c7",
              backgroundColor: "#f0f9ff",
              padding: "10px 14px",
              borderRadius: "8px",
              marginBottom: "14px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontWeight: "900", color: "#0369a1", fontSize: "12px" }}>
                🧪 {tx("بيانات أنبوبة العينة المسحوبة للمطابقة (Sample Verification)", "Cross-Match Sample Tube Verification")}
              </div>
              <div style={{ fontSize: "11px", marginTop: "4px" }}>
                <span>{tx("رقم الأنبوبة:", "Tube No:")} <strong>{sampleNum}</strong></span>
                <span style={{ margin: "0 8px" }}>|</span>
                <span>{tx("تاريخ السحب:", "Collection Date:")} <strong>{clinicalData?.sample?.sampleDate || "2026-10-09"} {clinicalData?.sample?.sampleTime || "22:40"}</strong></span>
                <span style={{ margin: "0 8px" }}>|</span>
                <span>{tx("اسم ساحب العينة:", "Phlebotomist:")} <strong>{clinicalData?.sample?.phlebotomist || tx("أخصائي السحب بالمعمل", "Lab Phlebotomist")}</strong></span>
              </div>
            </div>

            <div style={{ textAlign: "center" }}>
              <svg width="100" height="28" viewBox={`0 0 ${tubeBarcode.totalWidth} 40`} preserveAspectRatio="none">
                {tubeBarcode.bars.map((b, i) => (
                  <rect key={i} x={b.x} y={0} width={b.w} height="40" fill="#000000" />
                ))}
              </svg>
              <div style={{ fontSize: "8px", fontFamily: "monospace", fontWeight: "800" }}>*SAMP-{sampleNum}*</div>
            </div>
          </div>

          {/* Signatures Footer */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: "10px",
              marginTop: "20px",
              borderTop: "1px solid #cbd5e1",
              paddingTop: "12px",
              textAlign: "center",
              fontSize: "10px",
            }}
          >
            <div>
              <div style={{ fontWeight: "800", color: "#475569" }}>
                {tx("طبيب الحالة / القسم الطالب", "Ordering Physician / Ward")}
              </div>
              <div style={{ height: "35px" }}></div>
              <div style={{ borderTop: "1px dotted #94a3b8", paddingTop: "2px" }}>
                {tx("التوقيع والختم", "Signature & Stamp")}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: "800", color: "#475569" }}>
                {tx("ساحب عينة الدم (Phlebotomist)", "Phlebotomist (Sample Collector)")}
              </div>
              <div style={{ height: "35px" }}></div>
              <div style={{ borderTop: "1px dotted #94a3b8", paddingTop: "2px" }}>
                {tx("التوقيع والتاريخ", "Signature & Date")}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: "800", color: "#475569" }}>
                {tx("أخصائي بنك الدم (Lab Specialist)", "Blood Bank Specialist")}
              </div>
              <div style={{ height: "35px" }}></div>
              <div style={{ borderTop: "1px dotted #94a3b8", paddingTop: "2px" }}>
                {tx("التوقيع والاعتماد", "Signature & Approval")}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: "800", color: "#475569" }}>
                {tx("مستلم أكياس الدم (Ward Nurse)", "Receiving Ward Nurse")}
              </div>
              <div style={{ height: "35px" }}></div>
              <div style={{ borderTop: "1px dotted #94a3b8", paddingTop: "2px" }}>
                {tx("التوقيع وساعة الاستلام", "Signature & Time Received")}
              </div>
            </div>
          </div>

          <div
            style={{
              textAlign: "center",
              fontSize: "8.5px",
              color: "#94a3b8",
              marginTop: "14px",
              borderTop: "0.5px solid #e2e8f0",
              paddingTop: "4px",
            }}
          >
            {tx(
              tx("استمارة معتمدة رسمياً لطلب وصرف الدم ومشتقاته — منظومة بنك الدم الموحدة", "Officially approved blood & component transfusion request form — Unified Blood Bank System"),
              "Official accredited blood component transfusion & dispense form — Unified Blood Bank ERP"
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
