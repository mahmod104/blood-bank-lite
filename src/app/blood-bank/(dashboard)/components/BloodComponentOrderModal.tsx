"use client";

import { useState, useEffect } from "react";
import {
  createPatientCase,
  updatePatientCase,
  generateUniqueCaseNumber,
  generateUniqueMedicalRecordNumber,
} from "@/actions/bloodBankActions";
import SampleDataModal, { SampleData } from "./SampleDataModal";
import UnitReservationModal from "./UnitReservationModal";
import BloodComponentOrderPrintModal from "./BloodComponentOrderPrintModal";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface BloodComponentOrderModalProps {
  existingCase?: any | null;
  units: any[];
  onClose: () => void;
  onSuccess: (savedCase: any, msg: string) => void;
  onDirectIssue?: (savedCase: any) => void;
  onStartCrossMatch?: (savedCase: any) => void;
}

export default function BloodComponentOrderModal({
  existingCase,
  units = [],
  onClose,
  onSuccess,
  onDirectIssue,
  onStartCrossMatch,
}: BloodComponentOrderModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [loading, setLoading] = useState(false);

  // Sub-modals
  const [showSampleModal, setShowSampleModal] = useState(false);
  const [showReservationModal, setShowReservationModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Parse existing clinical extra notes if JSON
  let initialExtra: any = {};
  if (existingCase?.notes) {
    try {
      if (existingCase.notes.startsWith("{")) {
        initialExtra = JSON.parse(existingCase.notes);
      }
    } catch {
      // not JSON
    }
  }

  // Four-part name
  const existingNameParts = (existingCase?.patientName || "").split(" ");
  const [firstName, setFirstName] = useState(initialExtra.firstName || existingNameParts[0] || "");
  const [secondName, setSecondName] = useState(initialExtra.secondName || existingNameParts[1] || "");
  const [thirdName, setThirdName] = useState(initialExtra.thirdName || existingNameParts[2] || "");
  const [fourthName, setFourthName] = useState(initialExtra.fourthName || existingNameParts.slice(3).join(" ") || "");

  // Identification & Patient Demographics
  const [civilId, setCivilId] = useState(initialExtra.civilId || existingCase?.nationalId || "");
  const [healthInsuranceNo, setHealthInsuranceNo] = useState(initialExtra.healthInsuranceNo || "");
  const [driverLicense, setDriverLicense] = useState(initialExtra.driverLicense || "");
  const [fileNumber, setFileNumber] = useState(initialExtra.fileNumber || existingCase?.medicalRecordNo || "");
  const [birthDate, setBirthDate] = useState(initialExtra.birthDate || "1954-10-22");
  const [age, setAge] = useState(initialExtra.age || "72");
  const [gender, setGender] = useState<"MALE" | "FEMALE">(initialExtra.gender || "FEMALE");
  const [phone, setPhone] = useState(existingCase?.phone || "");

  // Request Meta
  const [requestNumber, setRequestNumber] = useState(existingCase?.caseNumber || "1");
  const [category, setCategory] = useState(initialExtra.category || "PRIVATE SUB PATIENT");
  const [department, setDepartment] = useState(initialExtra.department || "OP - OUT PATIENT");
  const [ward, setWard] = useState(initialExtra.ward || existingCase?.hospitalLocation || (isEn ? "Surgery Ward" : "عنبر الجراحة"));
  const [physician, setPhysician] = useState(existingCase?.doctorName || (isEn ? "Dr. Consultant" : "د. استشاري الجراحة والباطنة"));

  // Clinical & History
  const [diagnosis, setDiagnosis] = useState(initialExtra.diagnosis || "ANM - ANEMIA");
  const [indication, setIndication] = useState(initialExtra.indication || (isEn ? "RBC transfusion for severe anemia" : "نقل كرات دم حمراء لعلاج هبوط الهيموجلوبين"));
  const [transfusions, setTransfusions] = useState<"UNKNOWN" | "NONE" | "PREVIOUS">(initialExtra.transfusions || "UNKNOWN");
  const [pregnancies, setPregnancies] = useState<string>(initialExtra.pregnancies || "UNKNOWN");
  const [surgeryType, setSurgeryType] = useState(initialExtra.surgeryType || "");
  const [priority, setPriority] = useState<string>(existingCase?.priority || "24 HOURS");

  // Blood Order
  const [bloodGroup, setBloodGroup] = useState(existingCase?.bloodGroup || "B+");
  const [bloodComponent, setBloodComponent] = useState(existingCase?.requestedComponent || "Packed Rbcs sagM");
  const [requestedUnits, setRequestedUnits] = useState<number | string>(existingCase?.requestedUnits || 1);
  const [expectedDate, setExpectedDate] = useState(initialExtra.expectedDate || "");
  const [expectedTime, setExpectedTime] = useState(initialExtra.expectedTime || "");

  // Additional fields
  const [medicationTherapy, setMedicationTherapy] = useState(initialExtra.medicationTherapy || "");
  const [remarks, setRemarks] = useState(initialExtra.remarks || (typeof existingCase?.notes === "string" && !existingCase.notes.startsWith("{") ? existingCase.notes : ""));

  // Sample Data State
  const [sampleData, setSampleData] = useState<SampleData>(
    initialExtra.sample || {
      sampleNumber: "2506687",
      entryDate: "2026-10-09",
      entryTime: "22:40",
      sampleDate: "2026-10-09",
      sampleTime: "22:40",
      origin: isEn ? "Outpatient / Reception" : "العيادات الخارجية / الاستقبال",
      phlebotomist: isEn ? "Lab Phlebotomist" : "أخصائي سحب العينات بالمعمل",
    }
  );

  // Auto calculate age if birthDate changes
  useEffect(() => {
    if (birthDate) {
      const birthYear = new Date(birthDate).getFullYear();
      const currentYear = new Date().getFullYear();
      if (!isNaN(birthYear) && birthYear > 1900 && birthYear <= currentYear) {
        setAge(String(currentYear - birthYear));
      }
    }
  }, [birthDate]);

  // Auto generate Request Number and File Number for new cases (توليد تلقائي تسلسلي)
  useEffect(() => {
    if (!existingCase?.id) {
      generateUniqueCaseNumber()
        .then((cn) => {
          if (cn) setRequestNumber(cn);
        })
        .catch(() => { });
      generateUniqueMedicalRecordNumber()
        .then((mrn) => {
          if (mrn) setFileNumber(mrn);
        })
        .catch(() => { });
    }
  }, [existingCase]);

  // Combined full name
  const fullName = [firstName, secondName, thirdName, fourthName].filter(Boolean).join(" ");

  // Units matching / reserved for this case
  const reservedUnits = units.filter((u) => {
    return (
      u.status === "RESERVED" &&
      (u.notes?.includes(existingCase?.caseNumber || "XYZ") ||
        u.notes?.includes(existingCase?.patientName || "XYZ"))
    );
  });

  const handleSaveOrder = async () => {
    if (!fullName.trim()) {
      alert(tx("يرجى إدخال اسم المريض (الاسم الأول والأب على الأقل)", "Please enter patient name (first name and father name at least)"));
      return;
    }
    if (!civilId.trim() && !fileNumber.trim()) {
      alert(tx("وفقاً للاشتراطات الطبية لبنك الدم: يجب إدخال الرقم القومي (Civil ID) أو رقم الملف الطبي", "According to blood bank requirements: Civil ID or Medical File No must be entered"));
      return;
    }

    setLoading(true);

    const extraPayload = {
      firstName,
      secondName,
      thirdName,
      fourthName,
      civilId,
      healthInsuranceNo,
      driverLicense,
      fileNumber,
      birthDate,
      age,
      gender,
      category,
      department,
      ward,
      diagnosis,
      indication,
      transfusions,
      pregnancies,
      surgeryType,
      expectedDate,
      expectedTime,
      medicationTherapy,
      remarks,
      sample: sampleData,
    };

    const notesJson = JSON.stringify(extraPayload);

    try {
      if (existingCase?.id) {
        // Update
        const res = await updatePatientCase(existingCase.id, {
          patientName: fullName,
          medicalRecordNo: fileNumber || healthInsuranceNo || undefined,
          nationalId: civilId || undefined,
          phone: phone || undefined,
          bloodGroup,
          requestedComponent: bloodComponent,
          requestedUnits: Number(requestedUnits) || 1,
          hospitalLocation: `${department} - ${ward}`,
          doctorName: physician,
          financialAction: category.includes("INSURANCE") ? "INSURANCE" : category.includes("FREE") ? "FREE" : "CASH",
          priority: priority.includes("STAT") || priority.includes("EMERGENCY") ? "EMERGENCY" : priority.includes("URGENT") ? "URGENT" : "NORMAL",
          notes: notesJson,
        });

        if (res.success && res.data) {
          onSuccess(res.data, tx("تم بنجاح تحديث استمارة طلب الدم والمشتقات طبقاً للمواصفات القياسية", "Blood & component order form successfully updated to standard specifications"));
        } else {
          alert(res.error || tx("فشل تحديث الطلب", "Failed to update order"));
        }
      } else {
        // Create new
        const res = await createPatientCase({
          patientName: fullName,
          medicalRecordNo: fileNumber || healthInsuranceNo || undefined,
          nationalId: civilId || undefined,
          phone: phone || undefined,
          bloodGroup,
          requestedComponent: bloodComponent,
          requestedUnits: Number(requestedUnits) || 1,
          hospitalLocation: `${department} - ${ward}`,
          doctorName: physician,
          financialAction: category.includes("INSURANCE") ? "INSURANCE" : category.includes("FREE") ? "FREE" : "CASH",
          priority: priority.includes("STAT") || priority.includes("EMERGENCY") ? "EMERGENCY" : priority.includes("URGENT") ? "URGENT" : "NORMAL",
          notes: notesJson,
        });

        if (res.success && res.data) {
          onSuccess(res.data, tx("تم تسجيل طلب وحالة نقل الدم بنجاح وإصدار كود الطلب", "Blood transfusion request successfully registered and order code issued"));
        } else {
          alert(res.error || tx("فشل تسجيل الطلب", "Failed to register order"));
        }
      }
    } catch {
      alert(tx("حدث خطأ أثناء حفظ طلب نقل الدم", "An error occurred while saving blood transfusion request"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        zIndex: 1500,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px",
        overflowY: "auto",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        style={{
          backgroundColor: "#ebebeb",
          width: "100%",
          maxWidth: "1100px",
          borderRadius: "12px",
          boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
          border: "2px solid #b91c1c",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "94vh",
        }}
      >
        {/* Official Title Bar */}
        <div
          style={{
            background: "linear-gradient(180deg, #991b1b 0%, #7f1d1d 100%)",
            color: "#ffffff",
            padding: "8px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #450a0a",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.1rem" }}>🩸</span>
            <span style={{ fontWeight: "900", fontSize: "0.92rem", letterSpacing: "0.5px" }}>
              BLOOD COMPONENT ORDER SYSTEM
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                backgroundColor: "#b91c1c",
                color: "#fef2f2",
                padding: "2px 8px",
                borderRadius: "4px",
                fontSize: "0.75rem",
                fontWeight: "800",
              }}
            >
              Menu
            </span>
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.2)",
                border: "none",
                color: "#ffffff",
                width: "24px",
                height: "24px",
                borderRadius: "4px",
                cursor: "pointer",
                fontWeight: "bold",
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Sub Header */}
        <div
          style={{
            backgroundColor: "#f5f5f5",
            padding: "8px 20px",
            borderBottom: "1px solid #d4d4d8",
            textAlign: "center",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "900", color: "#b91c1c", letterSpacing: "1px" }}>
            BLOOD COMPONENT ORDER
          </h2>
          <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#1e3a8a", marginTop: "2px" }}>
            {tx("طلب صرف ونقل مكونات ومشتقات الدم — Blood Transfusion Services", "Blood Transfusion & Component Request — Blood Transfusion Services")}
          </div>
        </div>

        {/* Modal Main Area: Left Form + Right Units Issued Box */}
        <div
          style={{
            padding: "10px 14px",
            overflowY: "auto",
            flex: 1,
            backgroundColor: "#f4f4f5",
            display: "grid",
            gridTemplateColumns: "1fr 240px",
            gap: "10px",
          }}
        >
          {/* LEFT: Detailed Form */}
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {/* Row 1: Health Insurance # + Driver's License */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 100px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Health Insurance #</label>
              <input
                type="text"
                value={healthInsuranceNo}
                onChange={(e) => setHealthInsuranceNo(e.target.value)}
                placeholder={tx("رقم بطاقة التأمين", "Insurance Card No")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Driver&apos;s License</label>
              <input
                type="text"
                value={driverLicense}
                onChange={(e) => setDriverLicense(e.target.value)}
                placeholder={tx("رخصة القيادة", "Driving License")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 2: Civil ID */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>{tx("Civil ID (الرقم القومي) *", "Civil ID (National ID) *")}</label>
              <input
                type="text"
                value={civilId}
                onChange={(e) => setCivilId(e.target.value)}
                placeholder="25310221201365"
                maxLength={14}
                style={{ padding: "3px 6px", border: "1.5px solid #ef4444", borderRadius: "4px", fontSize: "0.82rem", fontWeight: "800", letterSpacing: "1px", backgroundColor: "#fff", fontFamily: "monospace" }}
              />
            </div>

            {/* Row 3: Four-part Name */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>first Name *</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={isEn ? "First" : "صفيه"}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", fontWeight: "700", backgroundColor: "#fff" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>second Name *</label>
              <input
                type="text"
                value={secondName}
                onChange={(e) => setSecondName(e.target.value)}
                placeholder={isEn ? "Second" : "محمد"}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", backgroundColor: "#fff" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#374151" }}>third Name *</label>
              <input
                type="text"
                value={thirdName}
                onChange={(e) => setThirdName(e.target.value)}
                placeholder={isEn ? "Third" : "العدوى"}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", backgroundColor: "#fff" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#374151" }}>fourth Name *</label>
              <input
                type="text"
                value={fourthName}
                onChange={(e) => setFourthName(e.target.value)}
                placeholder={isEn ? "Fourth" : "حسن"}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 4: Birth date, Age, Gender */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 120px 50px 60px 55px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Date of birth</label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                style={{ padding: "2px 4px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Age *</label>
              <input
                type="text"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                style={{ padding: "2px 4px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", textAlign: "center", fontWeight: "800", backgroundColor: "#fff" }}
              />
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                style={{ padding: "2px 4px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              >
                <option value="FEMALE">{tx("FEMALE (أنثى)", "FEMALE")}</option>
                <option value="MALE">{tx("MALE (ذكر)", "MALE")}</option>
              </select>
            </div>

            {/* Row 5: Request Number, Category */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 140px 70px 1fr", alignItems: "center", gap: "6px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Request number</label>
                <span style={{ fontSize: "0.62rem", background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "0 4px", borderRadius: "3px", fontWeight: "700" }}>تلقائي ✨</span>
              </div>
              <input
                type="text"
                value={requestNumber}
                readOnly
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", fontWeight: "800", backgroundColor: "#f8fafc", color: "#9f1239", cursor: "not-allowed" }}
              />
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              >
                <option value="PRIVATE SUB PATIENT">{tx("PRIVATE SUB PATIENT (نقدي)", "PRIVATE / CASH")}</option>
                <option value="HEALTH INSURANCE">{tx("HEALTH INSURANCE (تأمين)", "HEALTH INSURANCE")}</option>
                <option value="STATE EXPENSE">{tx("STATE EXPENSE (نفقة الدولة)", "STATE EXPENSE")}</option>
                <option value="FREE SERVICE">{tx("FREE SERVICE (مجاني)", "FREE SERVICE")}</option>
              </select>
            </div>

            {/* Row 6: File Number & Phone */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 140px 50px 1fr", alignItems: "center", gap: "6px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>File number</label>
                <span style={{ fontSize: "0.62rem", background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "0 4px", borderRadius: "3px", fontWeight: "700" }}>تلقائي ✨</span>
              </div>
              <input
                type="text"
                value={fileNumber}
                readOnly
                placeholder="MRN-2026-XXXX"
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", fontWeight: "800", backgroundColor: "#f8fafc", color: "#1e40af", cursor: "not-allowed" }}
              />
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010..."
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 7: Department & Ward */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 50px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Department *</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              >
                <option value="OP - OUT PATIENT">{tx("OP (عيادات خارجية)", "OP - Outpatient")}</option>
                <option value="IN - INPATIENT">{tx("IN (قسم داخلي)", "IN - Inpatient")}</option>
                <option value="ICU - INTENSIVE CARE">{tx("ICU (العناية المركزة)", "ICU - Intensive Care")}</option>
                <option value="OR - SURGERY">{tx("OR (غرفة العمليات)", "OR - Operating Room")}</option>
                <option value="ER - EMERGENCY">{tx("ER (طوارئ)", "ER - Emergency")}</option>
              </select>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Ward *</label>
              <input
                type="text"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder={tx("عنبر الجراحة", "Surgery Ward")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 8: Physician */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Physician</label>
              <input
                type="text"
                value={physician}
                onChange={(e) => setPhysician(e.target.value)}
                placeholder={tx("اسم الطبيب المعالج", "Treating Physician Name")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 9: Diagnosis & Indication */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Diagnosis *</label>
              <input
                type="text"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder={tx("ANM - ANEMIA / هبوط حاد", "ANM - ANEMIA")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Indication</label>
              <input
                type="text"
                value={indication}
                onChange={(e) => setIndication(e.target.value)}
                placeholder={tx("دواعي نقل الدم", "Transfusion Indication")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 10: Transfusions, Pregnancies, Surgery type */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 90px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Transfusions *</label>
              <select
                value={transfusions}
                onChange={(e) => setTransfusions(e.target.value as any)}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              >
                <option value="UNKNOWN">UNKNOWN</option>
                <option value="NONE">NONE</option>
                <option value="PREVIOUS">PREVIOUS</option>
              </select>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Pregnancies *</label>
              <select
                value={pregnancies}
                onChange={(e) => setPregnancies(e.target.value)}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              >
                <option value="UNKNOWN">UNKNOWN</option>
                <option value="NONE">NONE</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3+">3+</option>
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Surgery type</label>
              <input
                type="text"
                value={surgeryType}
                onChange={(e) => setSurgeryType(e.target.value)}
                placeholder={tx("نوع العملية المقررة", "Scheduled Surgery Type")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 11: Priority & Blood Group */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 90px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Priority *</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                style={{ padding: "3px 6px", border: "1.5px solid #ef4444", borderRadius: "4px", fontSize: "0.76rem", fontWeight: "800", backgroundColor: "#fff" }}
              >
                <option value="EMERGENCY">{tx("🚨 STAT / EMERGENCY (طوارئ)", "🚨 STAT / EMERGENCY")}</option>
                <option value="URGENT">{tx("⚡ URGENT (عاجل)", "⚡ URGENT")}</option>
                <option value="24 HOURS">{tx("⏳ 24 HOURS (خلال 24 ساعة)", "⏳ 24 HOURS")}</option>
                <option value="ROUTINE">{tx("📅 ROUTINE (روتيني)", "📅 ROUTINE")}</option>
              </select>

              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>{tx("فصيلة المريض *", "Patient Blood Group *")}</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                style={{ padding: "3px 6px", border: "1.5px solid #dc2626", borderRadius: "4px", fontSize: "0.82rem", fontWeight: "900", color: "#b91c1c", backgroundColor: "#fef2f2" }}
              >
                {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "PENDING"].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            {/* Row 12: Blood Component & Units */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 80px 70px", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>Blood Component *</label>
              <select
                value={bloodComponent}
                onChange={(e) => setBloodComponent(e.target.value)}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", fontWeight: "700", backgroundColor: "#fff" }}
              >
                <option value="Packed Rbcs sagM">{tx("Packed Rbcs sagM (كرات حمراء)", "Packed RBCs SAGM")}</option>
                <option value="Packed Rbcs cpda">Packed Rbcs cpda</option>
                <option value="Packed Rbcs filter">Packed Rbcs filter</option>
                <option value="Packed Rbcs irradiated">Packed Rbcs irradiated</option>
                <option value="FFP">{tx("FFP (بلازما طازجة مجمدة)", "FFP (Fresh Frozen Plasma)")}</option>
                <option value="FP">{tx("FP (بلازما عادية)", "FP (Frozen Plasma)")}</option>
                <option value="Platelets">{tx("Platelets (صفائح دموية)", "Platelets")}</option>
                <option value="CRYO">{tx("CRYO (كرايو)", "CRYO (Cryoprecipitate)")}</option>
                <option value="CSP">{tx("CSP (بلازما مروقة)", "CSP (Cryo-Poor Plasma)")}</option>
              </select>

              <label style={{ fontSize: "0.76rem", fontWeight: "800", color: "#dc2626" }}>No. of units *</label>
              <input
                type="number"
                min={1}
                max={50}
                value={requestedUnits}
                onChange={(e) => {
                  const val = e.target.value;
                  setRequestedUnits(val === "" ? "" : parseInt(val) || 0);
                }}
                onBlur={() => {
                  if (!requestedUnits || Number(requestedUnits) < 1) {
                    setRequestedUnits(1);
                  }
                }}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.78rem", fontWeight: "800", textAlign: "center", backgroundColor: "#fff" }}
              />
            </div>

            {/* Row 13: Medication & Remarks */}
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Medication/Therapy</label>
              <input
                type="text"
                value={medicationTherapy}
                onChange={(e) => setMedicationTherapy(e.target.value)}
                placeholder={tx("العلاجات والأدوية الحالية", "Current Medications & Treatments")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: "6px" }}>
              <label style={{ fontSize: "0.76rem", fontWeight: "700", color: "#374151" }}>Remarks</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={tx("ملاحظات سريرية أو إدارية", "Clinical or Administrative Notes")}
                style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.76rem", backgroundColor: "#fff" }}
              />
            </div>
          </div>

          {/* RIGHT COLUMN: Huge ABO/Rh + UNITS ISSUED Box matching Photo 2 */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {/* Units Issued Card */}
            <div
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                padding: "10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                minHeight: "220px",
                boxShadow: "inset 0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ fontSize: "0.80rem", fontWeight: "900", color: "#1e3a8a", letterSpacing: "1px", marginBottom: "4px" }}>
                UNITS ISSUED
              </div>

              {/* Giant Red Blood Group Display */}
              <div
                style={{
                  fontSize: "2.8rem",
                  fontWeight: "900",
                  color: "#dc2626",
                  lineHeight: 1,
                  margin: "6px 0",
                  textShadow: "0 2px 4px rgba(220, 38, 38, 0.2)",
                  fontFamily: "Arial, sans-serif",
                }}
              >
                {bloodGroup}
              </div>

              {/* Issued or Reserved Units list */}
              <div style={{ width: "100%", marginTop: "6px", flex: 1 }}>
                <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#64748b", borderBottom: "1px solid #e2e8f0", paddingBottom: "2px" }}>
                  {tx("الأكياس المحجوزة / المنصرفة:", "Reserved / Dispensed Units:")}
                </div>
                {reservedUnits.length === 0 ? (
                  <div style={{ textAlign: "center", color: "#94a3b8", fontSize: "0.72rem", padding: "10px 0" }}>
                    {tx("لا توجد أكياس محجوزة بعد", "No units reserved yet")}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "4px" }}>
                    {reservedUnits.map((u) => (
                      <div
                        key={u.id}
                        style={{
                          backgroundColor: "#f0fdf4",
                          border: "1px solid #86efac",
                          borderRadius: "4px",
                          padding: "4px 6px",
                          fontSize: "0.72rem",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <strong style={{ color: "#166534" }}>{u.bagNumber}</strong>
                        <span style={{ color: "#047857" }}>{u.component}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Last Request Info */}
              <div
                style={{
                  width: "100%",
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: "6px",
                  fontSize: "0.70rem",
                  color: "#475569",
                  fontWeight: "700",
                }}
              >
                Last Request:{" "}
                <span style={{ color: "#0284c7" }}>
                  {existingCase?.caseNumber ? `${existingCase.caseNumber}` : tx("طلب جديد", "New Order")}
                </span>
              </div>
            </div>

            {/* Quick Sample Info Box */}
            <div
              style={{
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "8px",
                padding: "8px",
                fontSize: "0.72rem",
              }}
            >
              <div style={{ fontWeight: "800", color: "#b91c1c", marginBottom: "2px" }}>
                {tx("🧪 أنبوبة العينة الحالية:", "🧪 Current Sample Tube:")}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tx("رقم العينة:", "Sample No:")}</span>
                <strong style={{ fontFamily: "monospace", color: "#991b1b" }}>{sampleData.sampleNumber}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
                <span>{tx("تاريخ السحب:", "Collection Date:")}</span>
                <span>{sampleData.sampleDate}</span>
              </div>
            </div>
          </div>
        </div>

        {/* DOLPHIN RED ACTION BAR (Exact match to Photo 2) */}
        <div
          style={{
            backgroundColor: "#d4d4d8",
            borderTop: "1px solid #a1a1aa",
            padding: "5px 12px",
            display: "flex",
            justifyContent: "center",
            gap: "5px",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={handleSaveOrder}
            disabled={loading}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "4px 14px",
              fontWeight: "900",
              fontSize: "0.78rem",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
            }}
          >
            {loading ? "Saving..." : "Save"}
          </button>

          <button
            type="button"
            onClick={() => setShowSampleModal(true)}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "4px 14px",
              fontWeight: "900",
              fontSize: "0.78rem",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
            }}
          >
            Sample
          </button>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "4px 14px",
              fontWeight: "900",
              fontSize: "0.78rem",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
            }}
          >
            Print
          </button>

          <button
            type="button"
            onClick={() => {
              if (onStartCrossMatch && existingCase) {
                onStartCrossMatch(existingCase);
                onClose();
              } else {
                alert(tx("يرجى حفظ الطلب أولاً للبدء في اختبار التوافق والمطابقة المجهرية", "Please save the order first before starting microscopic cross-match"));
              }
            }}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "4px 14px",
              fontWeight: "900",
              fontSize: "0.78rem",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
            }}
          >
            Results
          </button>

          <button
            type="button"
            onClick={() => setShowReservationModal(true)}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "4px 14px",
              fontWeight: "900",
              fontSize: "0.78rem",
              cursor: "pointer",
              boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
            }}
          >
            Reserve
          </button>

          <button
            type="button"
            onClick={() => {
              if (onDirectIssue && existingCase) {
                onDirectIssue(existingCase);
                onClose();
              } else {
                alert(tx("يرجى حفظ الطلب أولاً للانتقال إلى شاشة الصرف", "Please save the order first before proceeding to dispensing screen"));
              }
            }}
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "6px 18px",
              fontWeight: "900",
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
            }}
          >
            Issue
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
              fontWeight: "900",
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
            }}
          >
            Back
          </button>
        </div>
      </div>

      {/* SAMPLE DATA MODAL */}
      {showSampleModal && (
        <SampleDataModal
          patientCase={{ ...existingCase, patientName: fullName, bloodGroup, caseNumber: requestNumber }}
          initialSample={sampleData}
          onClose={() => setShowSampleModal(false)}
          onSave={(data) => {
            setSampleData(data);
            setShowSampleModal(false);
          }}
        />
      )}

      {/* UNIT RESERVATION MODAL */}
      {showReservationModal && (
        <UnitReservationModal
          patientCase={{ ...existingCase, patientName: fullName, bloodGroup, requestedComponent: bloodComponent, caseNumber: requestNumber }}
          units={units}
          onClose={() => setShowReservationModal(false)}
          onSuccess={(unit, msg) => {
            setShowReservationModal(false);
            alert(msg);
          }}
        />
      )}

      {/* BLOOD COMPONENT ORDER PRINT MODAL */}
      {showPrintModal && (
        <BloodComponentOrderPrintModal
          patientCase={{
            ...existingCase,
            patientName: fullName,
            bloodGroup,
            caseNumber: requestNumber,
            requestedComponent: bloodComponent,
            requestedUnits: Number(requestedUnits) || 1,
            priority,
            hospitalLocation: `${department} - ${ward}`,
            doctorName: physician,
          }}
          clinicalData={{
            civilId,
            healthInsuranceNo,
            fileNumber,
            age,
            gender,
            ward,
            diagnosis,
            indication,
            transfusions,
            pregnancies,
            surgeryType,
            expectedDate,
            expectedTime,
            remarks,
            sample: sampleData,
          }}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}

