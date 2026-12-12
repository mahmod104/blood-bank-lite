"use client";

import { useState, useEffect, useRef } from "react";
import {
  reserveUnitForPatientCase,
  saveCrossMatchTest,
  toggleCrossMatchResult,
  updateCrossMatchRecord,
} from "@/actions/bloodBankActions";
import { getPreferredEmployeeName } from "@/lib/auditHelpers";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";
import { parseRequestedItems, parseMotherBabyData } from "./RegistrationTab";

interface CompatibilityTabProps {
  units: any[];
  issuances: any[];
  crossMatches?: any[];
  patientCases?: any[];
  selectedCase?: any | null;
  defaultEmployeeName?: string;
  onClearSelectedCase?: () => void;
  onOpenIssueModal: (unit: any, mode?: any, patientCase?: any) => void;
  onSaveCrossMatch?: (data: any) => Promise<boolean>;
  onRefreshData?: () => Promise<void>;
}

export default function CompatibilityTab({
  units,
  issuances,
  crossMatches = [],
  patientCases = [],
  selectedCase = null,
  defaultEmployeeName,
  onClearSelectedCase,
  onOpenIssueModal,
  onSaveCrossMatch,
  onRefreshData,
}: CompatibilityTabProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [patientGroup, setPatientGroup] = useState<string>("A+");
  const [componentType, setComponentType] = useState<"RBC" | "PLASMA">("RBC");
  const [showCrossMatchModal, setShowCrossMatchModal] = useState<boolean>(false);
  const [submittingTest, setSubmittingTest] = useState<boolean>(false);

  // التحكم في تعديل وتبديل سجلات التوافق
  const [updatingTestId, setUpdatingTestId] = useState<string | null>(null);
  const [editingTest, setEditingTest] = useState<any | null>(null);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [editSaving, setEditSaving] = useState<boolean>(false);
  const [editFormData, setEditFormData] = useState({
    patientName: "",
    patientBloodGroup: "A+",
    crossMatchResult: "COMPATIBLE" as "COMPATIBLE" | "INCOMPATIBLE" | "EMERGENCY_UNMATCHED",
    doctorName: "",
    hospitalLocation: "",
    testedBy: "",
    notes: "",
  });

  // =========================================================================
  // سير عمل التوافق المباشر للحالة المسجلة (Audio Workflow & Reserve Lifecycle)
  // =========================================================================
  const [activeCase, setActiveCase] = useState<any | null>(selectedCase || null);
  const [scannedBagInput, setScannedBagInput] = useState<string>("");
  const [selectedBagUnit, setSelectedBagUnit] = useState<any | null>(null);
  const [bagLookupError, setBagLookupError] = useState<string | null>(null);
  const [reserveLoading, setReserveLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [babyCrossMatched, setBabyCrossMatched] = useState<boolean>(false);
  const [motherCrossMatched, setMotherCrossMatched] = useState<boolean>(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // مزامنة الحالة المسجلة عند تمريرها
  useEffect(() => {
    if (selectedCase) {
      setActiveCase(selectedCase);
      if (selectedCase.bloodGroup && selectedCase.bloodGroup !== "PENDING") {
        setPatientGroup(selectedCase.bloodGroup);
      }
      // إذا كان للحالة كيس محجوز مسبقاً
      if (selectedCase.assignedBags) {
        const matchingAssigned = units.find(
          (u) => u.bagNumber === selectedCase.assignedBags || u.barcode === selectedCase.assignedBags
        );
        if (matchingAssigned) {
          setSelectedBagUnit(matchingAssigned);
          setScannedBagInput(matchingAssigned.bagNumber);
        }
      }
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 250);
    }
  }, [selectedCase, units]);

  // دالة البحث التلقائي ومسح الباركود
  const handleBagSearch = (query: string) => {
    const q = query.trim();
    setScannedBagInput(q);
    setBagLookupError(null);
    if (!q) {
      setSelectedBagUnit(null);
      return;
    }

    const found = units.find(
      (u) =>
        u.barcode.toLowerCase() === q.toLowerCase() ||
        u.bagNumber.toLowerCase() === q.toLowerCase() ||
        (u.lineNo && u.lineNo.toLowerCase() === q.toLowerCase())
    );

    if (found) {
      setSelectedBagUnit(found);
      setBagLookupError(null);
    } else {
      setSelectedBagUnit(null);
      setBagLookupError(tx("⚠️ لم يتم العثور على كيس دم بهذا الباركود أو رقم الكيس في الثلاجات.", "⚠️ No blood bag found with this barcode or bag number in refrigerators."));
    }
  };

  // 1. مرحلة الحجز المبدئي للتجهيز والتوافق (Reserve)
  const handleStageReserve = async () => {
    if (!activeCase || !selectedBagUnit) return;
    setReserveLoading(true);
    try {
      const res = await reserveUnitForPatientCase({
        caseId: activeCase.id,
        unitId: selectedBagUnit.id,
        stage: "RESERVE_PREPARE",
        testedBy: getPreferredEmployeeName(defaultEmployeeName, isEn ? "Blood Bank Specialist" : "أخصائي بنك الدم"),
      });
      if (res.success) {
        setFeedback({ type: "success", msg: res.message ? translateText(res.message) : tx("تم حجز الكيس بنجاح.", "Blood bag reserved successfully.") });
        if (onRefreshData) await onRefreshData();
      } else {
        setFeedback({ type: "error", msg: res.error ? translateText(res.error) : tx("فشل حجز الكيس", "Failed to reserve blood bag") });
      }
    } catch {
      setFeedback({ type: "error", msg: tx("حدث خطأ أثناء حجز الكيس", "Error occurred while reserving bag") });
    } finally {
      setReserveLoading(false);
    }
  };

  // 2. مرحلة تأكيد التوافق التام (Reserve - Compatible)
  const handleStageCompatible = async () => {
    if (!activeCase || !selectedBagUnit) return;
    const mb = parseMotherBabyData(activeCase);
    if (mb && (!babyCrossMatched || !motherCrossMatched)) {
      setFeedback({
        type: "error",
        msg: tx(
          "⚠️ طلب أم وطفل: يجب تأكيد فحص التوافق لعينة الطفل وعينة الأم معاً قبل اعتماد الكيس.",
          "⚠️ Mother & Baby Order: You must verify both Baby and Mother cross-match tests before finalizing."
        ),
      });
      return;
    }
    setReserveLoading(true);
    try {
      const res = await reserveUnitForPatientCase({
        caseId: activeCase.id,
        unitId: selectedBagUnit.id,
        stage: "RESERVE_COMPATIBLE",
        testedBy: getPreferredEmployeeName(defaultEmployeeName, isEn ? "Blood Bank Specialist" : "أخصائي بنك الدم"),
        notes: mb
          ? `توافق مزدوج معتمد (الطفل: ${activeCase.patientName} [${activeCase.bloodGroup}] + الأم: ${mb.motherName} [${mb.motherBloodGroup}]) — الصرف باسم الطفل فقط`
          : undefined,
      });
      if (res.success) {
        setSelectedBagUnit((prev: any) => ({
          ...prev,
          status: "RESERVED",
          notes: isEn ? `Compatible and finalized for: ${activeCase.patientName} (${activeCase.caseNumber})` : `متوافق ومحجوز نهائياً للحالة: ${activeCase.patientName} (${activeCase.caseNumber})`,
        }));
        setFeedback({ type: "success", msg: res.message ? translateText(res.message) : tx("تم تأكيد التوافق بنجاح.", "Compatibility confirmed successfully.") });
        if (onRefreshData) await onRefreshData();
      } else {
        setFeedback({ type: "error", msg: res.error ? translateText(res.error) : tx("فشل تأكيد التوافق", "Failed to confirm compatibility") });
      }
    } catch {
      setFeedback({ type: "error", msg: tx("حدث خطأ أثناء توثيق التوافق", "Error occurred while documenting compatibility") });
    } finally {
      setReserveLoading(false);
    }
  };

  // 3. حالة عدم التوافق (Incompatible)
  const handleStageIncompatible = async () => {
    if (!activeCase || !selectedBagUnit) return;
    if (!confirm(tx("هل أنت متأكد من تسجيل نتيجة عدم التوافق (Incompatible)؟ سيتم تحرير الكيس ليبقى متاحاً لمريض آخر بالثلاجة.", "Are you sure you want to record Incompatible? The bag will be released back to available inventory."))) return;
    setReserveLoading(true);
    try {
      await saveCrossMatchTest({
        unitId: selectedBagUnit.id,
        patientName: activeCase.patientName,
        medicalRecordNo: activeCase.medicalRecordNo,
        patientBloodGroup: activeCase.bloodGroup,
        hospitalLocation: activeCase.hospitalLocation,
        doctorName: activeCase.doctorName,
        crossMatchResult: "INCOMPATIBLE",
        notes: isEn ? "Microscopic cross-match revealed immune incompatibility - bag excluded" : "فحص التوافق المجهري أظهر عدم تطابق مناعي - تم استبعاد الكيس",
      });
      await reserveUnitForPatientCase({
        caseId: activeCase.id,
        unitId: selectedBagUnit.id,
        stage: "RELEASE",
      });
      setSelectedBagUnit(null);
      setScannedBagInput("");
      setFeedback({ type: "error", msg: tx("تم توثيق عدم التوافق ❌. تم تحرير الكيس، يمكنك الآن مسح باركود كيس آخر.", "Incompatibility documented ❌. Bag released, you can now scan another bag barcode.") });
      if (onRefreshData) await onRefreshData();
      setTimeout(() => barcodeInputRef.current?.focus(), 200);
    } catch {
      setFeedback({ type: "error", msg: tx("حدث خطأ أثناء تسجيل عدم التوافق", "Error occurred while recording incompatibility") });
    } finally {
      setReserveLoading(false);
    }
  };

  // 4. تسليم وصرف الكيس فوراً
  const handleIssueNow = () => {
    if (!activeCase || !selectedBagUnit) return;
    onOpenIssueModal(selectedBagUnit, "INTERNAL", activeCase);
  };

  // 5. إلغاء الحجز وتحرير الكيس
  const handleReleaseBag = async () => {
    if (!activeCase || !selectedBagUnit) return;
    if (!confirm(tx("هل تريد إلغاء حجز هذا الكيس وإعادته للرصيد المتاح؟", "Do you want to cancel reservation for this bag and return it to available stock?"))) return;
    setReserveLoading(true);
    try {
      const res = await reserveUnitForPatientCase({
        caseId: activeCase.id,
        unitId: selectedBagUnit.id,
        stage: "RELEASE",
      });
      if (res.success) {
        setSelectedBagUnit(null);
        setScannedBagInput("");
        setFeedback({ type: "success", msg: res.message ? translateText(res.message) : tx("تم تحرير الكيس بنجاح.", "Bag released successfully.") });
        if (onRefreshData) await onRefreshData();
      }
    } finally {
      setReserveLoading(false);
    }
  };

  // تبديل سريع لنتيجة فحص التوافق (Quick Toggle: متوافق <-> غير متوافق)
  const handleQuickToggleResult = async (test: any, targetResult: "COMPATIBLE" | "INCOMPATIBLE") => {
    const confirmMsg =
      targetResult === "INCOMPATIBLE"
        ? (isEn ? `Are you sure you want to mark test for (${test.patientName}) bag (#${test.bagNumber}) as Incompatible? Bag will be immediately released.` : `هل أنت متأكد من تحويل فحص الحالة (${test.patientName}) للكيس (#${test.bagNumber}) إلى "غير متوافق"؟ سيتم تحرير الكيس فوراً وإلغاء حجزه ليبقى متاحاً لمرضى آخرين.`)
        : (isEn ? `Are you sure you want to re-approve test for (${test.patientName}) bag (#${test.bagNumber}) as Fully Compatible?` : `هل أنت متأكد من إعادة اعتماد فحص الحالة (${test.patientName}) للكيس (#${test.bagNumber}) كـ "متوافق تماماً"؟`);

    if (!confirm(confirmMsg)) return;

    setUpdatingTestId(test.id);
    try {
      const res = await toggleCrossMatchResult({
        id: test.rawId,
        type: test.type,
        newResult: targetResult,
        updatedBy: getPreferredEmployeeName(defaultEmployeeName, isEn ? "Blood Bank Specialist" : "أخصائي بنك الدم"),
      });

      if (res.success) {
        setFeedback({ type: "success", msg: res.message ? translateText(res.message) : tx("تم تحديث نتيجة التوافق بنجاح", "Cross-match result updated successfully") });
        if (onRefreshData) await onRefreshData();
      } else {
        setFeedback({ type: "error", msg: res.error ? translateText(res.error) : tx("فشل تعديل نتيجة التوافق", "Failed to update cross-match result") });
      }
    } catch {
      setFeedback({ type: "error", msg: tx("حدث خطأ غير متوقع أثناء تعديل نتيجة التوافق", "Unexpected error updating cross-match result") });
    } finally {
      setUpdatingTestId(null);
    }
  };

  // فتح نافذة التعديل الشامل لسجل التوافق
  const handleOpenEditModal = (test: any) => {
    setEditingTest(test);
    setEditFormData({
      patientName: test.patientName || "",
      patientBloodGroup: test.patientBloodGroup || "A+",
      crossMatchResult: (test.result || "COMPATIBLE") as any,
      doctorName: test.doctorName || "",
      hospitalLocation: test.hospitalLocation || "",
      testedBy: test.testedBy || "",
      notes: test.notes || "",
    });
    setEditModalOpen(true);
  };

  // حفظ التعديلات الشاملة للسجل
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTest) return;

    setEditSaving(true);
    try {
      const res = await updateCrossMatchRecord({
        id: editingTest.rawId,
        type: editingTest.type,
        patientName: editFormData.patientName,
        patientBloodGroup: editFormData.patientBloodGroup,
        crossMatchResult: editFormData.crossMatchResult,
        doctorName: editFormData.doctorName,
        hospitalLocation: editFormData.hospitalLocation,
        testedBy: editFormData.testedBy,
        notes: editFormData.notes,
      });

      if (res.success) {
        setFeedback({ type: "success", msg: res.message ? translateText(res.message) : tx("تم حفظ وتحديث بيانات فحص التوافق بنجاح", "Cross-match record updated successfully") });
        setEditModalOpen(false);
        setEditingTest(null);
        if (onRefreshData) await onRefreshData();
      } else {
        setFeedback({ type: "error", msg: res.error ? translateText(res.error) : tx("فشل حفظ التعديلات", "Failed to save changes") });
      }
    } catch {
      setFeedback({ type: "error", msg: tx("حدث خطأ أثناء حفظ التعديل", "Error occurred while saving changes") });
    } finally {
      setEditSaving(false);
    }
  };

  // Cross-Match Test Form State
  const [cmForm, setCmForm] = useState({
    patientName: "",
    patientBloodGroup: "A+",
    patientAge: 35,
    patientGender: "MALE",
    medicalRecordNo: "",
    selectedUnitId: 0,
    crossMatchResult: "COMPATIBLE",
    doctorName: isEn ? "Dr. Blood Bank Specialist" : "د. أخصائي بنك الدم",
    hospitalLocation: isEn ? "Inpatient Dept / OR" : "القسم الداخلي / العمليات",
    financialAction: "GOV_HOSPITAL",
    notes: "",
  });

  const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  // Helper functions for medical component identification
  const isPlasmaComponent = (comp?: string | null): boolean => {
    if (!comp) return false;
    const c = comp.toLowerCase();
    return (
      c.includes("plasma") ||
      c.includes("ffp") ||
      c.includes("fp") ||
      c.includes("بلازما") ||
      c.includes("كرايو") ||
      c.includes("cryo") ||
      c.includes("csp") ||
      c.includes("مروقة")
    );
  };

  const isPlateletComponent = (comp?: string | null): boolean => {
    if (!comp) return false;
    const c = comp.toLowerCase();
    return c.includes("platelet") || c.includes("صفائح") || c.includes("plt");
  };

  // RBC Compatibility Map (Who can give packed RBCs to Patient)
  // O is Universal Donor for RBCs, AB is Universal Recipient
  const rbcDonorsMap: Record<string, string[]> = {
    "O-": ["O-"],
    "O+": ["O+", "O-"],
    "A-": ["A-", "O-"],
    "A+": ["A+", "A-", "O+", "O-"],
    "B-": ["B-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"],
  };

  // Plasma Compatibility Map (Who can give plasma to Patient)
  // AB is the sole Universal Plasma Donor (no anti-A / anti-B antibodies) - gives to (A, B, O, AB)
  // Groups A, B, and O only donate plasma to their own identical group!
  // Therefore, each patient receives plasma from their own group OR from AB only.
  const plasmaDonorsMap: Record<string, string[]> = {
    "O-": ["O-", "O+", "AB-", "AB+"],
    "O+": ["O+", "O-", "AB+", "AB-"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "A-", "AB+", "AB-"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "B-", "AB+", "AB-"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+", "AB-"],
  };

  const compatibleDonors = componentType === "RBC"
    ? (rbcDonorsMap[patientGroup] || [patientGroup])
    : (plasmaDonorsMap[patientGroup] || [patientGroup]);

  const contraindicatedDonors = bloodGroups.filter(
    (g) => !compatibleDonors.includes(g)
  );

  // Available matching units currently in stock, strictly segregated by component type
  const matchingUnits = units.filter((u) => {
    if (u.status !== "AVAILABLE") return false;
    const bagIsPlasma = isPlasmaComponent(u.component);
    if (componentType === "PLASMA") {
      return bagIsPlasma && compatibleDonors.includes(u.bloodGroup);
    } else {
      return !bagIsPlasma && !isPlateletComponent(u.component) && compatibleDonors.includes(u.bloodGroup);
    }
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {/* التنبيهات المباشرة */}
      {feedback && (
        <div
          style={{
            background: feedback.type === "success" ? "#065f46" : "#991b1b",
            color: "#ffffff",
            padding: "8px 14px",
            borderRadius: "8px",
            fontWeight: "700",
            fontSize: "0.78rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1rem" }}>{feedback.type === "success" ? "✅" : "⚠️"}</span>
            <span>{feedback.msg}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            style={{ background: "transparent", border: "none", color: "white", cursor: "pointer", fontWeight: "bold" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* سير عمل التوافق المباشر للحالة المسجلة مع مسح الباركود ومراحل Reserve (الملف الصوتي) */}
      {/* ========================================================================= */}
      {activeCase ? (
        <div
          style={{
            background: "linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)",
            borderRadius: "12px",
            border: "1.5px solid #6366f1",
            padding: "10px 14px",
            boxShadow: "0 2px 10px rgba(99, 102, 241, 0.08)",
          }}
        >
          {/* رأس الكارت */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              borderBottom: "1px solid #e2e8f0",
              paddingBottom: "8px",
              marginBottom: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  background: "linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  boxShadow: "0 2px 6px rgba(79, 70, 229, 0.25)",
                }}
              >
                🔬
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "900", color: "#0f172a" }}>
                    {tx("طلب فحص التوافق وحجز الكيس للحالة: ", "Cross-Match & Unit Reservation Request for: ")}{activeCase.patientName}
                  </h2>
                  <span
                    style={{
                      background: "#e0e7ff",
                      color: "#3730a3",
                      padding: "1px 6px",
                      borderRadius: "6px",
                      fontSize: "0.72rem",
                      fontWeight: "800",
                    }}
                  >
                    {activeCase.caseNumber}
                  </span>
                </div>
                <p style={{ margin: "1px 0 0", color: "#64748b", fontSize: "0.72rem" }}>
                  {tx("بيانات المريض محملة وثابتة تلقائياً. امسح باركود كيس الدم واضبط مرحلة الحجز والتوافق.", "Patient details auto-loaded. Scan blood bag barcode and set reservation/compatibility stage.")}
                </p>
              </div>
            </div>

            <div style={{ display: "flex", gap: "6px" }}>
              <button
                onClick={() => {
                  setActiveCase(null);
                  setSelectedBagUnit(null);
                  setScannedBagInput("");
                  if (onClearSelectedCase) onClearSelectedCase();
                }}
                style={{
                  background: "#f1f5f9",
                  border: "1px solid #cbd5e1",
                  color: "#475569",
                  padding: "4px 10px",
                  borderRadius: "6px",
                  fontSize: "0.74rem",
                  fontWeight: "700",
                  cursor: "pointer",
                }}
              >
                {tx("✕ إنهاء واختيار حالة أخرى", "✕ Finish & Select Another Case")}
              </button>
            </div>
          </div>

          {/* بيانات المريض الثابتة (Patient Data - Locked & Read-Only) */}
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "8px",
              padding: "8px 12px",
              marginBottom: "10px",
            }}
          >
            <div style={{ fontSize: "0.74rem", fontWeight: "800", color: "#6366f1", marginBottom: "6px" }}>
              {tx("📋 بيانات المريض المسجلة بالاستقبال (بيانات ثابتة):", "📋 Reception Registered Patient Demographics (Read-Only):")}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                gap: "8px",
                fontSize: "0.75rem",
              }}
            >
              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("اسم المريض", "Patient Name")}</span>
                <strong style={{ color: "#0f172a" }}>{activeCase.patientName}</strong>
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("الرقم الطبي / القومي", "Medical / National ID")}</span>
                <strong style={{ color: "#0f172a" }}>
                  {activeCase.medicalRecordNo ? (isEn ? `MRN: ${activeCase.medicalRecordNo}` : `طبي: ${activeCase.medicalRecordNo}`) : (activeCase.nationalId ? (isEn ? `NID: ${activeCase.nationalId}` : `قومي: ${activeCase.nationalId}`) : tx("غير مسجل", "Unregistered"))}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("فصيلة دم المريض", "Patient Blood Group")}</span>
                <span
                  style={{
                    background: activeCase.bloodGroup && activeCase.bloodGroup !== "PENDING" ? "#fee2e2" : "#fef3c7",
                    color: activeCase.bloodGroup && activeCase.bloodGroup !== "PENDING" ? "#991b1b" : "#92400e",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    fontWeight: "900",
                    fontSize: "0.78rem",
                  }}
                >
                  {activeCase.bloodGroup || "PENDING"}
                </span>
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("المشتق والكمية المطلوبة", "Component & Quantity")}</span>
                {(() => {
                  const items = parseRequestedItems(activeCase);
                  if (items.length > 1) {
                    return (
                      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginTop: "2px" }}>
                        {items.map((it, idx) => (
                          <span
                            key={idx}
                            style={{
                              background: it.component.toLowerCase().includes("plasma") || it.component.toLowerCase().includes("ffp") ? "#ecfdf5" : (it.component.toLowerCase().includes("plt") || it.component.toLowerCase().includes("platelet") ? "#fffbeb" : "#fef2f2"),
                              color: it.component.toLowerCase().includes("plasma") || it.component.toLowerCase().includes("ffp") ? "#047857" : (it.component.toLowerCase().includes("plt") || it.component.toLowerCase().includes("platelet") ? "#b45309" : "#b91c1c"),
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontWeight: "900",
                              fontSize: "0.74rem",
                              border: "1px solid #cbd5e1",
                            }}
                          >
                            🩸 {formatComponent(it.component)} ({it.quantity} {tx("كيس", "Bags")})
                          </span>
                        ))}
                      </div>
                    );
                  }
                  return (
                    <strong style={{ color: "#be123c" }}>
                      {formatComponent(activeCase.requestedComponent)} ({activeCase.requestedUnits || 1} {tx("كيس", "Bags")})
                    </strong>
                  );
                })()}
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("القسم / الطبيب", "Department / Physician")}</span>
                <strong style={{ color: "#0f172a" }}>
                  {translateText(activeCase.hospitalLocation)} {activeCase.doctorName ? (isEn ? `- Dr. ${activeCase.doctorName}` : `- د. ${activeCase.doctorName}`) : ""}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("المعاملة المالية", "Financial Type")}</span>
                <strong style={{ color: "#0284c7" }}>
                  {activeCase.financialAction === "GOV_HOSPITAL" ? tx("حكومي", "Gov") : (activeCase.financialAction === "CREDIT" ? tx("آجل", "Credit") : (activeCase.financialAction === "INSURANCE" ? tx("تأمين", "Insurance") : tx("نقدي", "Cash")))}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b", fontSize: "0.68rem", display: "block" }}>{tx("حالة الطلب", "Order Status")}</span>
                <span
                  style={{
                    background:
                      activeCase.status === "COMPLETED" ? "#dcfce7"
                      : activeCase.status === "READY_FOR_ISSUE" ? "#e0f2fe"
                      : activeCase.status === "IN_PROGRESS" ? "#ede9fe"
                      : "#ffedd5",
                    color:
                      activeCase.status === "COMPLETED" ? "#166534"
                      : activeCase.status === "READY_FOR_ISSUE" ? "#0369a1"
                      : activeCase.status === "IN_PROGRESS" ? "#6d28d9"
                      : "#c2410c",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    fontWeight: "800",
                    fontSize: "0.72rem",
                  }}
                >
                  {activeCase.status === "COMPLETED"
                    ? tx("✅ تم الصرف", "✅ Issued")
                    : activeCase.status === "READY_FOR_ISSUE"
                    ? tx("📤 قيد الصرف", "📤 Ready for Issue")
                    : activeCase.status === "IN_PROGRESS"
                    ? tx("🔬 قيد التوافق", "🔬 Testing")
                    : tx("⏳ بانتظار التوافق", "⏳ Pending Match")}
                </span>
              </div>
            </div>

            {(() => {
              const mb = parseMotherBabyData(activeCase);
              if (!mb) return null;
              return (
                <div style={{ marginTop: "10px", background: "#fdf2f8", border: "1.5px solid #fbcfe8", borderRadius: "10px", padding: "10px 14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
                    <span style={{ fontWeight: "900", fontSize: "0.82rem", color: "#9d174d" }}>
                      🤱 {tx("بروتوكول التوافق المزدوج (الأم والطفل) — الصرف النهائي باسم الطفل فقط", "Mother & Baby Dual Cross-Match Protocol — Issued in Baby's Name Only")}
                    </span>
                    <span style={{ fontSize: "0.75rem", fontWeight: "800", background: "#fce7f3", color: "#831843", padding: "2px 8px", borderRadius: "6px" }}>
                      {tx("الأم:", "Mother:")} {mb.motherName} ({mb.motherBloodGroup})
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "0.78rem", fontWeight: "700", color: "#831843" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={babyCrossMatched}
                        onChange={(e) => setBabyCrossMatched(e.target.checked)}
                      />
                      <span>✅ {tx(`توافق عيّنة الطفل (${activeCase.bloodGroup || "PENDING"})`, `Baby Cross-Match Compatible (${activeCase.bloodGroup || "PENDING"})`)}</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={motherCrossMatched}
                        onChange={(e) => setMotherCrossMatched(e.target.checked)}
                      />
                      <span>✅ {tx(`توافق عيّنة الأم (${mb.motherBloodGroup})`, `Mother Cross-Match Compatible (${mb.motherBloodGroup})`)}</span>
                    </label>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* حقل ضرب الباركود / إدخال رقم كيس الدم (Barcode Scan Box) */}
          <div
            style={{
              background: "#f0fdf4",
              border: "1.5px dashed #16a34a",
              borderRadius: "8px",
              padding: "8px 12px",
              marginBottom: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <span style={{ fontSize: "1.1rem" }}>📷</span>
              <label style={{ fontWeight: "900", fontSize: "0.82rem", color: "#166534" }}>
                {tx("مسح أو إدخال كيس الدم المطلوب عمل توافق له (Blood Bag Barcode):", "Scan or Enter Target Blood Bag (Barcode):")}
              </label>
            </div>
            <p style={{ margin: "0 0 6px", fontSize: "0.72rem", color: "#15803d" }}>
              {tx("استخدم قارئ الباركود لمسح ملصق الكيس مباشرة، أو اكتب رقم الكيس أو رقم التيوب (Line No):", "Use barcode scanner directly on bag label, or type bag number / line tube number:")}
            </p>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                ref={barcodeInputRef}
                type="text"
                placeholder={tx("📷 اضرب الباركود هنا (مثال: *H111B+* أو 111)...", "📷 Scan barcode here (e.g. *H111B+* or 111)...")}
                value={scannedBagInput}
                onChange={(e) => handleBagSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleBagSearch(scannedBagInput);
                  }
                }}
                style={{
                  flex: 1,
                  minWidth: "200px",
                  padding: "5px 10px",
                  borderRadius: "6px",
                  border: "1.5px solid #16a34a",
                  fontSize: "0.85rem",
                  fontWeight: "700",
                  fontFamily: "inherit",
                  outline: "none",
                  background: "#ffffff",
                }}
              />

              {/* قائمة اختيار سريع من الثلاجة للأكياس المتطابقة */}
              <select
                onChange={(e) => {
                  const bagNum = e.target.value;
                  if (bagNum) handleBagSearch(bagNum);
                }}
                value={selectedBagUnit ? selectedBagUnit.bagNumber : ""}
                style={{
                  minWidth: "200px",
                  padding: "5px 8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  fontSize: "0.76rem",
                  fontFamily: "inherit",
                  background: "#ffffff",
                  cursor: "pointer",
                }}
              >
                <option value="">{tx("-- أو اختر كيس متاح بالثلاجة --", "-- Or select available bag from refrigerator --")}</option>
                {units
                  .filter((u) => u.status === "AVAILABLE" || (activeCase.assignedBags && u.bagNumber === activeCase.assignedBags))
                  .map((u) => {
                    const uIsPlasma = isPlasmaComponent(u.component);
                    const patientGroup = activeCase.bloodGroup;
                    const isCaseComp = uIsPlasma
                      ? (plasmaDonorsMap[patientGroup] || []).includes(u.bloodGroup)
                      : (rbcDonorsMap[patientGroup] || []).includes(u.bloodGroup);

                    return (
                      <option key={u.id} value={u.bagNumber}>
                        {isCaseComp ? "✓" : "⚠️"} #{u.bagNumber} — {u.bloodGroup} — {formatComponent(u.component)} {uIsPlasma ? tx("(بلازما)", "(Plasma)") : ""}
                      </option>
                    );
                  })}
              </select>
            </div>

            {bagLookupError && (
              <div style={{ marginTop: "6px", color: "#dc2626", fontWeight: "700", fontSize: "0.74rem" }}>
                {bagLookupError}
              </div>
            )}
          </div>

          {/* تفاصيل الكيس الممسوح وأزرار مراحل الـ Reserve والتوافق */}
          {selectedBagUnit ? (
            <div
              style={{
                background: "#ffffff",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                padding: "10px 14px",
                boxShadow: "0 1px 4px rgba(0,0,0,0.02)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "1.1rem" }}>🩸</span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: "800", color: "#0f172a" }}>
                      {tx("كيس الدم المختار: ", "Selected Blood Bag: ")}#{selectedBagUnit.bagNumber}
                    </h3>
                    <span style={{ fontSize: "0.70rem", color: "#64748b" }}>
                      {tx("الباركود: ", "Barcode: ")}<code style={{ color: "#be123c", fontWeight: "bold" }}>{selectedBagUnit.barcode}</code>
                      {selectedBagUnit.lineNo ? (isEn ? ` | Tube Line: ${selectedBagUnit.lineNo}` : ` | رقم التيوب: ${selectedBagUnit.lineNo}`) : ""}
                    </span>
                  </div>
                </div>

                {/* شارة حالة الكيس */}
                {(() => {
                  const isCompatible = selectedBagUnit.notes?.includes("متوافق") || selectedBagUnit.notes?.includes("COMPATIBLE");
                  if (isCompatible) {
                    return (
                      <span
                        style={{
                          background: "#ecfdf5",
                          color: "#047857",
                          padding: "3px 12px",
                          borderRadius: "12px",
                          fontWeight: "900",
                          fontSize: "0.74rem",
                          border: "1px solid #a7f3d0",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                        }}
                      >
                        <span>✅</span>
                        <span>{tx("متوافق ومعتمد للصرف (COMPATIBLE)", "Compatible & Approved for Issue (COMPATIBLE)")}</span>
                      </span>
                    );
                  }
                  if (selectedBagUnit.status === "RESERVED") {
                    return (
                      <span
                        style={{
                          background: "#fef3c7",
                          color: "#92400e",
                          padding: "3px 12px",
                          borderRadius: "12px",
                          fontWeight: "800",
                          fontSize: "0.72rem",
                          border: "1px solid #fde68a",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                        }}
                      >
                        <span>⏳</span>
                        <span>{tx("محجوز قيد فحص التوافق (RESERVED)", "Reserved for Testing (RESERVED)")}</span>
                      </span>
                    );
                  }
                  return (
                    <span
                      style={{
                        background: "#dcfce7",
                        color: "#166534",
                        padding: "3px 12px",
                        borderRadius: "12px",
                        fontWeight: "800",
                        fontSize: "0.72rem",
                        border: "1px solid #bbf7d0",
                      }}
                    >
                      {tx("● متاح بالرصيد (AVAILABLE)", "● Available in Stock (AVAILABLE)")}
                    </span>
                  );
                })()}
              </div>

              {/* بيانات الكيس الفنية */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: "6px",
                  background: "#f8fafc",
                  padding: "6px 10px",
                  borderRadius: "6px",
                  marginBottom: "10px",
                  fontSize: "0.74rem",
                }}
              >
                <div>
                  <span style={{ color: "#64748b", display: "block", fontSize: "0.68rem" }}>{tx("فصيلة الكيس", "Bag Blood Group")}</span>
                  <strong style={{ color: "#be123c", fontSize: "0.9rem" }}>{selectedBagUnit.bloodGroup}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b", display: "block", fontSize: "0.68rem" }}>{tx("المشتق", "Component")}</span>
                  <strong>{selectedBagUnit.component}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b", display: "block", fontSize: "0.68rem" }}>{tx("موقع التخزين", "Storage Location")}</span>
                  <strong>{selectedBagUnit.storageLocation ? translateText(selectedBagUnit.storageLocation) : tx("الثلاجة الرئيسية", "Main Refrigerator")}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b", display: "block", fontSize: "0.68rem" }}>{tx("تاريخ الصلاحية", "Expiry Date")}</span>
                  <strong style={{ color: "#0f172a" }}>{new Date(selectedBagUnit.expiryDate).toLocaleDateString("ar-EG")}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b", display: "block", fontSize: "0.68rem" }}>{tx("التوافق المناعي", "Immunological Match")}</span>
                  {(() => {
                    const bagIsPlasma = isPlasmaComponent(selectedBagUnit.component);
                    const patientBloodGroup = activeCase.bloodGroup;
                    const isCaseComp = bagIsPlasma
                      ? (plasmaDonorsMap[patientBloodGroup] || []).includes(selectedBagUnit.bloodGroup)
                      : (rbcDonorsMap[patientBloodGroup] || []).includes(selectedBagUnit.bloodGroup);

                    if (isCaseComp) {
                      return (
                        <span style={{ color: "#059669", fontWeight: "800" }}>
                          {bagIsPlasma ? tx("✓ توافق بلازما معتمد", "✓ Compatible Plasma") : tx("✓ متطابق مناعياً", "✓ Compatible RBC")}
                        </span>
                      );
                    }
                    return (
                      <span style={{ color: "#dc2626", fontWeight: "900" }} title={tx("هذا الكيس غير متوافق مناعياً مع فصيلة المريض", "This unit is immunologically incompatible with patient")}>
                        {bagIsPlasma ? tx("⚠️ غير متطابق بلازما!", "⚠️ Plasma Incompatible!") : tx("⚠️ غير متطابق مناعياً!", "⚠️ RBC Incompatible!")}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* أزرار سير العمل: Reserve (التحضير) -> Reserve (متوافق) -> الصرف (كما في الملف الصوتي) */}
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                {/* مرحلة 1: Reserve (التحضير) */}
                <button
                  type="button"
                  disabled={reserveLoading || selectedBagUnit.status === "RESERVED"}
                  onClick={handleStageReserve}
                  style={{
                    background: selectedBagUnit.status === "RESERVED" ? "#f1f5f9" : "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
                    color: selectedBagUnit.status === "RESERVED" ? "#94a3b8" : "#ffffff",
                    border: "none",
                    padding: "5px 10px",
                    borderRadius: "6px",
                    fontWeight: "800",
                    fontSize: "0.74rem",
                    cursor: selectedBagUnit.status === "RESERVED" ? "not-allowed" : "pointer",
                    boxShadow: selectedBagUnit.status === "RESERVED" ? "none" : "0 2px 6px rgba(245, 158, 11, 0.25)",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                  title={tx("مرحلة الحجز المبدئي للتحضير والتوافق المجهري", "Initial reservation stage for preparation & microscopic match")}
                >
                  <span>⏳</span>
                  <span>{tx("1. حجز مبدئي (Reserve)", "1. Reserve Unit")}</span>
                </button>

                {/* مرحلة 2: Reserve (متوافق) */}
                {(() => {
                  const isCompatibleConfirmed = selectedBagUnit.notes?.includes("متوافق") || selectedBagUnit.notes?.includes("COMPATIBLE");
                  return (
                    <button
                      type="button"
                      disabled={reserveLoading}
                      onClick={handleStageCompatible}
                      style={{
                        background: isCompatibleConfirmed
                          ? "linear-gradient(135deg, #059669 0%, #047857 100%)"
                          : "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
                        color: "#ffffff",
                        border: "none",
                        padding: "5px 12px",
                        borderRadius: "6px",
                        fontWeight: "800",
                        fontSize: "0.74rem",
                        cursor: reserveLoading ? "not-allowed" : "pointer",
                        boxShadow: isCompatibleConfirmed
                          ? "0 2px 6px rgba(5, 150, 105, 0.3)"
                          : "0 2px 6px rgba(67, 56, 202, 0.25)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                      title={tx("تأكيد التوافق التام مجهرياً وحجز الكيس نهائياً للمريض", "Confirm full microscopic match and lock reservation")}
                    >
                      <span>✅</span>
                      <span>{isCompatibleConfirmed ? tx("تم تأكيد التوافق (Compatible) ✓", "Compatibility Confirmed (Compatible) ✓") : tx("2. تأكيد التوافق (Compatible)", "2. Confirm Compatible")}</span>
                    </button>
                  );
                })()}

                {/* مرحلة 3: الصرف المباشر */}
                <button
                  type="button"
                  onClick={handleIssueNow}
                  style={{
                    background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                    color: "#ffffff",
                    border: "none",
                    padding: "5px 14px",
                    borderRadius: "6px",
                    fontWeight: "800",
                    fontSize: "0.74rem",
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                  title={tx("صرف وتسليم كيس الدم للمريض وإصدار الفاتورة", "Dispense and issue blood bag to patient and generate invoice")}
                >
                  <span>📤</span>
                  <span>{tx("3. صرف وتسليم الكيس", "3. Issue & Dispense Bag")}</span>
                </button>

                {/* زر عدم التوافق */}
                <button
                  type="button"
                  disabled={reserveLoading}
                  onClick={handleStageIncompatible}
                  style={{
                    background: "#fee2e2",
                    color: "#991b1b",
                    border: "1px solid #fecaca",
                    padding: "5px 8px",
                    borderRadius: "6px",
                    fontWeight: "700",
                    fontSize: "0.72rem",
                    cursor: "pointer",
                  }}
                  title={tx("تسجيل عدم التطابق واستبعاد الكيس", "Record incompatibility and release bag")}
                >
                  {tx("❌ غير متوافق", "❌ Incompatible")}
                </button>

                {/* زر تحرير الكيس إذا كان محجوزاً */}
                {selectedBagUnit.status === "RESERVED" && (
                  <button
                    type="button"
                    disabled={reserveLoading}
                    onClick={handleReleaseBag}
                    style={{
                      background: "#f1f5f9",
                      color: "#475569",
                      border: "1px solid #cbd5e1",
                      padding: "5px 8px",
                      borderRadius: "6px",
                      fontWeight: "700",
                      fontSize: "0.72rem",
                      cursor: "pointer",
                    }}
                    title={tx("فك الحجز وإعادة الكيس متاحاً", "Release reservation and make bag available")}
                  >
                    {tx("↩️ إلغاء الحجز", "↩️ Cancel Reservation")}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              style={{
                textAlign: "center",
                padding: "12px",
                background: "#f8fafc",
                borderRadius: "8px",
                border: "1px dashed #cbd5e1",
                color: "#64748b",
                fontSize: "0.74rem",
              }}
            >
              <span>{tx("🔍 امسح أو اكتب باركود كيس الدم أعلاه للبدء في مرحلة الـ Reserve واختبار التوافق.", "🔍 Scan or type blood bag barcode above to start reservation and cross-match test.")}</span>
            </div>
          )}
        </div>
      ) : (
        /* في حال لم تكن هناك حالة مريض نشطة، إظهار شريط اختيار سريع لحالات المرضى المسجلة */
        patientCases.filter((c) => c.status !== "COMPLETED").length > 0 && (
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              padding: "10px 14px",
              border: "1px solid #e0e7ff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "1.2rem" }}>📋</span>
              <div>
                <strong style={{ color: "#3730a3", fontSize: "0.85rem" }}>
                  {tx("يوجد ", "There are ")}{patientCases.filter((c) => c.status !== "COMPLETED").length}{tx(" حالات بانتظار التوافق:", " cases awaiting cross-match:")}
                </strong>
                <p style={{ margin: 0, fontSize: "0.72rem", color: "#64748b" }}>
                  {tx("اختر أي حالة لنقل بياناتها فوراً والبدء بضرب باركود الكيس والتوافق:", "Select any case to auto-fill its data and start scanning bag barcode:")}
                </p>
              </div>
            </div>

            <select
              onChange={(e) => {
                const caseId = Number(e.target.value);
                const found = patientCases.find((c) => c.id === caseId);
                if (found) {
                  setActiveCase(found);
                  if (found.bloodGroup && found.bloodGroup !== "PENDING") {
                    setPatientGroup(found.bloodGroup);
                  }
                  setTimeout(() => barcodeInputRef.current?.focus(), 250);
                }
              }}
              defaultValue=""
              style={{
                padding: "5px 10px",
                borderRadius: "6px",
                border: "1px solid #6366f1",
                fontSize: "0.78rem",
                fontWeight: "700",
                fontFamily: "inherit",
                background: "#ffffff",
                cursor: "pointer",
                minWidth: "220px",
              }}
            >
              <option value="" disabled>
                {tx("-- اختر حالة مريض لبدء التوافق --", "-- Select patient case to start cross-match --")}
              </option>
              {patientCases
                .filter((c) => c.status !== "COMPLETED")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.patientName} [{c.caseNumber}] - {formatComponent(c.requestedComponent)} ({c.bloodGroup || "PENDING"})
                  </option>
                ))}
            </select>
          </div>
        )
      )}
      {/* Banner */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "10px 14px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.2rem",
              boxShadow: "0 4px 10px rgba(67, 56, 202, 0.25)",
            }}
          >
            🔬
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("التوافق والتطابق الفصيلي لنقل الدم (Cross-Matching & Blood Compatibility)", "Blood Compatibility & Cross-Matching (ABO/Rh)")}
            </h2>
            <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.74rem", fontWeight: "600" }}>
              {tx("حاسبة التوافق المناعي الفورية، فحص التطابق السريري، وكشف الأكياس المتاحة بالرصيد المناسبة للمريض", "Instant immunological compatibility calculator, clinical cross-match, and available matching stock")}
            </p>
          </div>
        </div>

        {/* ZER EDAFAT EKHTIYARAT EL TAWAFOQ (Top Banner Button) */}
        <button
          onClick={() => {
            const firstMatching = matchingUnits[0] || units.find((u) => u.status === "AVAILABLE");
            setCmForm((prev) => ({
              ...prev,
              patientBloodGroup: patientGroup,
              selectedUnitId: firstMatching ? firstMatching.id : 0,
            }));
            setShowCrossMatchModal(true);
          }}
          className="btn btn-primary"
          style={{
            background: "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
            border: "none",
            color: "#ffffff",
            padding: "6px 14px",
            borderRadius: "8px",
            fontWeight: "800",
            fontSize: "0.78rem",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(67, 56, 202, 0.25)",
          }}
        >
          <span>➕</span>
          <span>{tx("إجراء / إضافة اختبار توافق", "Perform / New Cross-Match Test")}</span>
        </button>
      </div>

      {/* Interactive Compatibility Calculator Card */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          padding: "10px 14px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.02)",
        }}
      >
        <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
          <span>⚡</span>
          <span>{tx("حاسبة فحص التوافق والمطابقة الفورية للمريض", "Instant Patient Compatibility Calculator")}</span>
        </h3>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginBottom: "12px" }}>
          {/* Patient Blood Group Selection */}
          <div>
            <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.76rem", color: "#334155" }}>
              {tx("اختر فصيلة دم المريض (Patient ABO/Rh):", "Select Patient Blood Group (ABO/Rh):")}
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "4px" }}>
              {bloodGroups.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setPatientGroup(bg)}
                  style={{
                    padding: "4px 2px",
                    borderRadius: "6px",
                    border: patientGroup === bg ? "2px solid #4338ca" : "1px solid #e2e8f0",
                    background: patientGroup === bg ? "rgba(67, 56, 202, 0.1)" : "#ffffff",
                    color: patientGroup === bg ? "#4338ca" : "#334155",
                    fontWeight: "900",
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          {/* Component Selection */}
          <div>
            <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.76rem", color: "#334155" }}>
              {tx("اختر نوع المشتق المطلوب (Component):", "Select Requested Component:")}
            </label>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                onClick={() => setComponentType("RBC")}
                style={{
                  flex: 1,
                  padding: "6px 8px",
                  borderRadius: "6px",
                  border: componentType === "RBC" ? "2px solid #e11d48" : "1px solid #e2e8f0",
                  background: componentType === "RBC" ? "rgba(225, 29, 72, 0.08)" : "#ffffff",
                  color: componentType === "RBC" ? "#be123c" : "#64748b",
                  fontWeight: "800",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "2px",
                }}
              >
                <span style={{ fontSize: "1rem" }}>🩸</span>
                <span>{tx("كرات دم حمراء (RBCs)", "Packed RBCs (RBCs)")}</span>
              </button>

              <button
                type="button"
                onClick={() => setComponentType("PLASMA")}
                style={{
                  flex: 1,
                  padding: "6px 8px",
                  borderRadius: "6px",
                  border: componentType === "PLASMA" ? "2px solid #f59e0b" : "1px solid #e2e8f0",
                  background: componentType === "PLASMA" ? "rgba(245, 158, 11, 0.08)" : "#ffffff",
                  color: componentType === "PLASMA" ? "#b45309" : "#64748b",
                  fontWeight: "800",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "2px",
                }}
              >
                <span style={{ fontSize: "1rem" }}>🧪</span>
                <span>{tx("بلازما طازجة (Plasma)", "Fresh Frozen Plasma (Plasma)")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Results Box */}
        <div
          style={{
            background: "#f8fafc",
            borderRadius: "8px",
            border: "1px solid #e2e8f0",
            padding: "10px 14px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "10px",
          }}
        >
          {/* Clinical Safety Insight Banner */}
          <div
            style={{
              gridColumn: "1 / -1",
              background: componentType === "PLASMA" ? "#fffbeb" : "#fef2f2",
              border: componentType === "PLASMA" ? "1px solid #fde68a" : "1px solid #fecaca",
              padding: "6px 12px",
              borderRadius: "6px",
              fontSize: "0.75rem",
              color: componentType === "PLASMA" ? "#92400e" : "#991b1b",
              lineHeight: 1.5,
            }}
          >
            {componentType === "PLASMA" ? (
              <>
                <strong>💡 {tx("قاعدة أمان توافق البلازما الطبية المعتمدة:", "Medical Plasma Transfusion Rule:")} </strong>
                {tx(
                  "فصيلة AB هي المعطي العام الوحيد للبلازما لخلوها من الأجسام المضادة (Anti-A / Anti-B) وتعطي لكل الفصائل. باقي الفصائل (A، B، O) تعطي فصيلتها فقط. ومريض O يستقبل بلازما من O أو AB فقط!",
                  "AB is the sole universal plasma donor (no anti-A/anti-B antibodies) and donates to all groups. Groups A, B, and O donate only to their identical group. Patient O receives plasma from O or AB only!"
                )}
              </>
            ) : (
              <>
                <strong>🩸 {tx("قاعدة أمان كرات الدم الحمراء:", "Packed RBC Transfusion Rule:")} </strong>
                {tx(
                  "فصيلة O- هي المعطي العام لكرات الدم الحمراء لخلو كرياتها من الأنتيجينات، وفصيلة AB+ هي المستقبل العام لكرات الدم الحمراء.",
                  "O- is the universal RBC donor (cells lack A, B, and D antigens). AB+ is the universal RBC recipient."
                )}
              </>
            )}
          </div>

          {/* Compatible Donors */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "4px", color: "#059669", fontWeight: "800", fontSize: "0.74rem", marginBottom: "4px" }}>
              <span>✓</span>
              <span>{tx("الفصائل المتوافقة للمريض", "Compatible Donor Groups for Patient")} ({patientGroup}):</span>
            </div>
            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
              {compatibleDonors.map((bg) => (
                <span
                  key={bg}
                  style={{
                    padding: "2px 8px",
                    borderRadius: "4px",
                    background: bg === patientGroup ? "#059669" : "#ecfdf5",
                    color: bg === patientGroup ? "#ffffff" : "#065f46",
                    fontWeight: "900",
                    fontSize: "0.78rem",
                    border: "1px solid #a7f3d0",
                  }}
                >
                  {bg} {bg === patientGroup && tx("(مطابقة)", "(Identical)")}
                </span>
              ))}
            </div>
          </div>

          {/* Contraindicated Donors */}
          {contraindicatedDonors.length > 0 && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "4px", color: "#dc2626", fontWeight: "800", fontSize: "0.74rem", marginBottom: "4px" }}>
                <span>✕</span>
                <span>{tx("فصائل ممنوعة تحذيرياً:", "Incompatible / Prohibited Groups:")}</span>
              </div>
              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                {contraindicatedDonors.map((bg) => (
                  <span
                    key={bg}
                    style={{
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background: "#fef2f2",
                      color: "#991b1b",
                      fontWeight: "800",
                      fontSize: "0.74rem",
                      border: "1px solid #fecaca",
                      textDecoration: "line-through",
                    }}
                  >
                    {bg}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Live stock count */}
          <div>
            <div style={{ color: "#4338ca", fontWeight: "800", fontSize: "0.74rem", marginBottom: "2px" }}>
              {tx("📦 الأكياس المتوافقة المتاحة بالثلاجات:", "📦 Compatible Bags Available in Stock:")}
            </div>
            <div style={{ fontSize: "1.3rem", fontWeight: "900", color: matchingUnits.length > 0 ? "#4338ca" : "#dc2626" }}>
              {matchingUnits.length} {tx("كيس متاح", "Available Bags")}
            </div>
          </div>
        </div>

        {/* List of matching available bags */}
        {matchingUnits.length > 0 && (
          <div style={{ marginTop: "10px" }}>
            <h4 style={{ margin: "0 0 8px", fontSize: "0.82rem", fontWeight: "800", color: "#334155" }}>
              {tx("الأكياس المتوافقة الجاهزة للصرف للمريض", "Compatible units ready for issue to patient")} ({patientGroup}):
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "8px" }}>
              {matchingUnits.map((u) => (
                <div
                  key={u.id}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.78rem" }}>{tx("كيس", "Bag")} #{u.bagNumber}</div>
                    <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                      {tx("فصيلة: ", "Group: ")}<strong style={{ color: "#be123c" }}>{u.bloodGroup}</strong> ({formatComponent(u.component)})
                    </div>
                    <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>
                      {tx("صلاحية: ", "Expiry: ")}{formatDate(u.expiryDate)}
                    </div>
                  </div>

                  <button
                    onClick={() => onOpenIssueModal(u)}
                    className="btn"
                    style={{
                      background: "#be123c",
                      color: "#ffffff",
                      border: "none",
                      padding: "4px 10px",
                      borderRadius: "6px",
                      fontWeight: "700",
                      fontSize: "0.72rem",
                      cursor: "pointer",
                    }}
                  >
                    {tx("صرف", "Issue")}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Visual Compatibility Reference Matrix */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          padding: "10px 14px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.02)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: "0 0 2px", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("📋 جدول التوافق المناعي المرجعي الشامل: دم وبلازما (Compatibility Matrix)", "📋 Comprehensive Compatibility Reference Matrix: RBC & Plasma")}
            </h3>
            <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
              {tx("ملاحظة سريرية: معايير توافق البلازما معكوسة مناعياً عن كرات الدم (AB معطي عام للبلازما - O معطي عام للدم)", "Clinical Notice: Plasma compatibility rules are inverted from RBCs (AB is universal plasma donor - O is universal RBC donor)")}
            </span>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "center", fontSize: "0.74rem" }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569", fontSize: "0.73rem" }}>
                <th style={{ padding: "6px 8px", textAlign: isEn ? "left" : "right" }}>{tx("فصيلة المريض", "Patient Blood Group")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("كرات دم حمراء مسموحة (RBCs)", "Allowed Packed RBCs")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("بلازما وكرايو مسموحة (Plasma / Cryo)", "Allowed Plasma / Cryo")}</th>
                <th style={{ padding: "6px 8px", textAlign: isEn ? "left" : "right" }}>{tx("ملاحظات الأمان السريري والتوافق", "Clinical Safety & Transfusion Rules")}</th>
              </tr>
            </thead>
            <tbody>
              {bloodGroups.map((bg) => {
                const isUniversalRbcDonor = bg === "O-";
                const isUniversalRbcRecipient = bg === "AB+";
                const isUniversalPlasmaDonor = bg === "AB+" || bg === "AB-";
                const isUniversalPlasmaRecipient = bg === "O+" || bg === "O-";

                return (
                  <tr key={bg} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.75rem" }}>
                    <td style={{ padding: "6px 8px", textAlign: isEn ? "left" : "right", fontWeight: "900", color: bg.includes("-") ? "#2563eb" : "#be123c", fontSize: "0.85rem" }}>
                      {bg}
                      {isUniversalRbcDonor && (
                        <span style={{ margin: "0 4px", fontSize: "0.66rem", background: "#fee2e2", color: "#991b1b", padding: "1px 5px", borderRadius: "4px", fontWeight: "700" }}>
                          {tx("معطي عام دم", "RBC Univ. Donor")}
                        </span>
                      )}
                      {isUniversalPlasmaDonor && (
                        <span style={{ margin: "0 4px", fontSize: "0.66rem", background: "#fef3c7", color: "#92400e", padding: "1px 5px", borderRadius: "4px", fontWeight: "700" }}>
                          {tx("معطي عام بلازما", "Plasma Univ. Donor")}
                        </span>
                      )}
                    </td>

                    <td style={{ padding: "6px 8px" }}>
                      <span style={{ fontWeight: "700", color: "#059669" }}>
                        {rbcDonorsMap[bg]?.join(isEn ? ", " : " ، ")}
                      </span>
                    </td>

                    <td style={{ padding: "6px 8px" }}>
                      <span style={{ fontWeight: "700", color: "#d97706" }}>
                        {plasmaDonorsMap[bg]?.join(isEn ? ", " : " ، ")}
                      </span>
                    </td>

                    <td style={{ padding: "6px 8px", textAlign: isEn ? "left" : "right", color: "#475569", fontSize: "0.72rem" }}>
                      {bg.startsWith("O")
                        ? tx("RBC: لا يستقبل إلا دم O | البلازما: يستقبل بلازما O أو AB فقط (يمنع بلازما A أو B)", "RBC: Receives O only | Plasma: Receives O or AB only (A & B plasma prohibited)")
                        : bg.startsWith("AB")
                        ? tx("RBC: يستقبل دم من أي فصيلة | البلازما: يستقبل بلازما AB فقط (وبلازما AB تعطي الكل)", "RBC: Receives any RBC | Plasma: Receives AB plasma only (AB plasma is universal donor)")
                        : bg.startsWith("A")
                        ? tx("RBC: يستقبل A أو O | البلازما: يستقبل A أو AB فقط (يمنع نقل بلازما O أو B)", "RBC: Receives A or O | Plasma: Receives A or AB only (O & B plasma prohibited)")
                        : tx("RBC: يستقبل B أو O | البلازما: يستقبل B أو AB فقط (يمنع نقل بلازما O أو A)", "RBC: Receives B or O | Plasma: Receives B or AB only (O & A plasma prohibited)")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Cross-Matched Issuances */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          padding: "10px 14px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.02)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("📑 سجل اختبارات التوافق والمطابقة المنفذة فعلياً (Cross-Match Records)", "📑 Executed Cross-Match & Compatibility Test Records")}
            </h3>
            <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
              {tx("سجل الفحوصات المخبرية للتطابق السريري المعتمدة لصرف ونقل أكياس الدم", "Laboratory log of clinical cross-matches approved for blood dispensing and transfusion")}
            </span>
          </div>

          <button
            onClick={() => {
              const firstMatching = matchingUnits[0] || units.find((u) => u.status === "AVAILABLE");
              setCmForm((prev) => ({
                ...prev,
                patientBloodGroup: patientGroup,
                selectedUnitId: firstMatching ? firstMatching.id : 0,
              }));
              setShowCrossMatchModal(true);
            }}
            className="btn"
            style={{
              background: "#4338ca",
              color: "#ffffff",
              border: "none",
              padding: "5px 12px",
              borderRadius: "6px",
              fontWeight: "800",
              fontSize: "0.76rem",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              cursor: "pointer",
              boxShadow: "0 2px 6px rgba(67, 56, 202, 0.25)",
            }}
          >
            <span>➕</span>
            <span>{tx("إضافة فحص توافق جديد", "Add New Cross-Match")}</span>
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.74rem" }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569", fontSize: "0.73rem" }}>
                <th style={{ padding: "6px 8px" }}>{tx("رقم الفحص / كود التوافق", "Test ID / Code")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("اسم المريض", "Patient Name")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("فصيلة المريض", "Patient Group")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("رقم كيس الدم / التيوب", "Bag # / Tube Line")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("فصيلة الكيس", "Bag Group")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("نتيجة التوافق (Cross-Match) والتبديل", "Result & Toggle")}</th>
                <th style={{ padding: "6px 8px" }}>{tx("تاريخ الفحص", "Test Date")}</th>
                <th style={{ padding: "6px 8px", textAlign: "center" }}>{tx("الإجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                // دمج وعرض كافة اختبارات التطابق مع معلومات التحكم والتعديل
                const combinedList = [
                  ...crossMatches.map((xm) => ({
                    id: `xm-${xm.id}`,
                    rawId: xm.id,
                    type: "CROSS_MATCH" as const,
                    number: xm.testNumber,
                    unitId: xm.unitId,
                    patientName: xm.patientName,
                    patientBloodGroup: xm.patientBloodGroup,
                    bagNumber: xm.bagNumber,
                    bloodGroup: xm.bloodGroup,
                    result: xm.crossMatchResult,
                    date: xm.testDate,
                    testedBy: xm.testedBy,
                    doctorName: xm.doctorName,
                    hospitalLocation: xm.hospitalLocation,
                    notes: xm.notes,
                    isIncompatible: xm.crossMatchResult === "INCOMPATIBLE",
                  })),
                  ...issuances.map((iss) => ({
                    id: `iss-${iss.id}`,
                    rawId: iss.id,
                    type: "ISSUANCE" as const,
                    number: iss.issuanceNumber,
                    unitId: iss.unitId,
                    patientName: iss.patientName,
                    patientBloodGroup: iss.patientBloodGroup || iss.unit?.bloodGroup,
                    bagNumber: iss.unit?.bagNumber,
                    bloodGroup: iss.unit?.bloodGroup,
                    result: iss.crossMatchResult || "COMPATIBLE",
                    date: iss.issuingDate,
                    testedBy: iss.issuedBy,
                    doctorName: iss.doctorName,
                    hospitalLocation: iss.hospitalLocation,
                    notes: iss.notes,
                    isIncompatible: iss.crossMatchResult === "INCOMPATIBLE",
                  })),
                ].filter((item, index, self) =>
                  index === self.findIndex((t) => t.number === item.number)
                ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

                if (combinedList.length === 0) {
                  return (
                    <tr>
                      <td colSpan={8} style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                        {tx("لا توجد فحوصات تطابق مسجلة حتى الآن", "No cross-match tests recorded yet")}
                      </td>
                    </tr>
                  );
                }

                return combinedList.map((test) => {
                  const isIncompatible = test.result === "INCOMPATIBLE";

                  return (
                    <tr
                      key={test.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        fontSize: "0.75rem",
                        backgroundColor: isIncompatible ? "#fff8f8" : "inherit",
                        transition: "background-color 0.15s ease",
                      }}
                    >
                      <td style={{ padding: "6px 8px", fontWeight: "700", fontFamily: "monospace" }}>
                        {isIncompatible ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ color: "#dc2626", background: "#fee2e2", border: "1px solid #fecdd3", padding: "1px 6px", borderRadius: "4px", fontSize: "0.68rem", fontWeight: "800" }}>
                              {tx("🚫 غير مصرح بالصرف", "🚫 Dispense Prohibited")}
                            </span>
                            <span style={{ fontSize: "0.68rem", color: "#64748b" }}>
                              {test.number.startsWith("ISS-") ? test.number.replace("ISS-", "XM-") : test.number}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: "#4338ca", fontWeight: "800" }}>{test.number}</span>
                        )}
                      </td>
                      <td style={{ padding: "6px 8px", fontWeight: "800", color: "#0f172a" }}>
                        {test.patientName}
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <span style={{ fontWeight: "800", color: "#4338ca" }}>
                          {test.patientBloodGroup || "O+"}
                        </span>
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <div style={{ fontWeight: "700" }}>#{test.bagNumber}</div>
                        {(() => {
                          const matchingU = units.find((u) => u.bagNumber === test.bagNumber);
                          return matchingU?.lineNo ? (
                            <div style={{ marginTop: "2px" }}>
                              <span
                                style={{
                                  background: "#fef3c7",
                                  color: "#92400e",
                                  border: "1px solid #fde68a",
                                  padding: "1px 4px",
                                  borderRadius: "4px",
                                  fontSize: "0.66rem",
                                  fontWeight: "800",
                                }}
                              >
                                {tx("🏷️ تيوب: ", "🏷️ Tube: ")}{matchingU.lineNo}
                              </span>
                            </div>
                          ) : null;
                        })()}
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <span style={{ fontWeight: "800", color: "#be123c" }}>
                          {test.bloodGroup}
                        </span>
                      </td>
                      {/* نتيجة التوافق وزر التبديل السريع */}
                      <td style={{ padding: "6px 8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          {isIncompatible ? (
                            <>
                              <span
                                style={{
                                  background: "#fef2f2",
                                  color: "#b91c1c",
                                  border: "1px solid #fecaca",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontWeight: "800",
                                  fontSize: "0.70rem",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                }}
                              >
                                {tx("❌ غير متوافق", "❌ Incompatible")}
                              </span>
                              <button
                                type="button"
                                disabled={updatingTestId === test.id}
                                onClick={() => handleQuickToggleResult(test, "COMPATIBLE")}
                                title={tx("تحويل الفحص إلى متوافق تماماً ومعتمد للصرف", "Convert test to Compatible & approve for issue")}
                                style={{
                                  background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "2px 8px",
                                  borderRadius: "5px",
                                  fontSize: "0.68rem",
                                  fontWeight: "800",
                                  cursor: updatingTestId === test.id ? "not-allowed" : "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  boxShadow: "0 1px 3px rgba(5, 150, 105, 0.2)",
                                }}
                              >
                                <span>🔄</span>
                                <span>{updatingTestId === test.id ? tx("جارٍ التحويل...", "Updating...") : tx("تحويل إلى متوافق ✓", "Set Compatible ✓")}</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <span
                                style={{
                                  background: "#ecfdf5",
                                  color: "#065f46",
                                  border: "1px solid #a7f3d0",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontWeight: "800",
                                  fontSize: "0.70rem",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                }}
                              >
                                {tx("✓ متوافق تماماً", "✓ Compatible")}
                              </span>
                              <button
                                type="button"
                                disabled={updatingTestId === test.id}
                                onClick={() => handleQuickToggleResult(test, "INCOMPATIBLE")}
                                title={tx("تحويل الفحص إلى غير متوافق واستبعاد الكيس وتحرير الحجز فوراً", "Mark incompatible, exclude bag, and release reservation")}
                                style={{
                                  background: "#fee2e2",
                                  color: "#991b1b",
                                  border: "1px solid #fecaca",
                                  padding: "2px 8px",
                                  borderRadius: "5px",
                                  fontSize: "0.68rem",
                                  fontWeight: "800",
                                  cursor: updatingTestId === test.id ? "not-allowed" : "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                }}
                              >
                                <span>🔄</span>
                                <span>{updatingTestId === test.id ? tx("جارٍ الاستبعاد...", "Excluding...") : tx("تحويل إلى غير متوافق ❌", "Set Incompatible ❌")}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: "6px 8px", color: "#64748b", fontSize: "0.72rem" }}>
                        {new Date(test.date).toLocaleString("ar-EG")}
                      </td>
                      {/* عمود الإجراءات والتعديل */}
                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(test)}
                          style={{
                            background: "#ffffff",
                            color: "#334155",
                            border: "1px solid #cbd5e1",
                            padding: "3px 8px",
                            borderRadius: "5px",
                            fontSize: "0.70rem",
                            fontWeight: "700",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                          }}
                          title={tx("تعديل تفاصيل السجل، اسم المريض، النتيجة والملاحظات", "Edit record details, patient name, result, and notes")}
                        >
                          <span>✏️</span>
                          <span>{tx("تعديل", "Edit")}</span>
                        </button>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL: إجراء واختبار التوافق والمطابقة المباشر */}
      {/* ======================================================== */}
      {showCrossMatchModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "680px",
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              border: "1px solid #e2e8f0",
              direction: "rtl",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
                color: "#ffffff",
                borderRadius: "16px 16px 0 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "1.4rem" }}>🔬</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800" }}>
                    {tx("إجراء واختبار التوافق والمطابقة (Cross-Match Test)", "Execute Cross-Match Test")}
                  </h3>
                  <p style={{ margin: 0, fontSize: "0.78rem", opacity: 0.9 }}>
                    {tx("مطابقة عينة دم المريض مع كيس الدم المستهدف والتحقق السريري", "Match patient blood sample with target unit & clinical verification")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCrossMatchModal(false)}
                style={{
                  background: "rgba(255, 255, 255, 0.15)",
                  border: "none",
                  borderRadius: "8px",
                  color: "#ffffff",
                  width: "32px",
                  height: "32px",
                  fontSize: "1.2rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ✕
              </button>
            </div>

            {/* Quick Case Selection from Registration */}
            {patientCases && patientCases.length > 0 && (
              <div
                style={{
                  padding: "12px 24px",
                  background: "#f0fdf4",
                  borderBottom: "1px solid #bbf7d0",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <span style={{ fontSize: "1.1rem" }}>📋</span>
                <label style={{ fontSize: "0.84rem", fontWeight: "800", color: "#166534", whiteSpace: "nowrap" }}>
                  {tx("استيراد حالة مسجلة:", "Import Registered Case:")}
                </label>
                <select
                  onChange={(e) => {
                    const c = patientCases.find((x: any) => x.id === Number(e.target.value));
                    if (c) {
                      setCmForm((prev) => ({
                        ...prev,
                        patientName: c.patientName,
                        patientBloodGroup: c.bloodGroup !== "PENDING" ? c.bloodGroup : prev.patientBloodGroup,
                        medicalRecordNo: c.medicalRecordNo || c.nationalId || "",
                        doctorName: c.doctorName || prev.doctorName,
                        hospitalLocation: c.hospitalLocation || prev.hospitalLocation,
                        financialAction: c.financialAction || prev.financialAction,
                        notes: c.caseNumber ? (isEn ? `Case Order: ${c.caseNumber}` : `طلب حالة: ${c.caseNumber}`) : "",
                      }));
                      if (c.bloodGroup && c.bloodGroup !== "PENDING") {
                        setPatientGroup(c.bloodGroup);
                      }
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "1px solid #86efac",
                    background: "#ffffff",
                    fontSize: "0.82rem",
                    fontWeight: "700",
                    color: "#14532d",
                  }}
                >
                  <option value="">{tx("-- اختر مريضاً مسجلاً من قائمة الاستقبال للملء التلقائي --", "-- Select registered patient for autofill --")}</option>
                  {patientCases
                    .filter((c: any) => c.status !== "COMPLETED")
                    .map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.patientName} ({c.bloodGroup}) - {formatComponent(c.requestedComponent)} -{" "}
                        {c.medicalRecordNo ? (isEn ? `MRN: ${c.medicalRecordNo}` : `رقم طبي: ${c.medicalRecordNo}`) : (isEn ? `NID: ${c.nationalId}` : `قومي: ${c.nationalId}`)}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Modal Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cmForm.patientName.trim()) {
                  alert(tx("يرجى إدخال اسم المريض", "Please enter patient name"));
                  return;
                }
                if (!cmForm.selectedUnitId) {
                  alert(tx("يرجى اختيار كيس الدم المراد إجراء الفحص عليه", "Please select target blood bag to test"));
                  return;
                }

                setSubmittingTest(true);
                try {
                  const unit = units.find((u) => u.id === Number(cmForm.selectedUnitId));
                  if (!unit) {
                    alert(tx("الكيس المختار غير متوفر", "Selected blood bag is unavailable"));
                    setSubmittingTest(false);
                    return;
                  }

                  if (onSaveCrossMatch) {
                    const ok = await onSaveCrossMatch({
                      unitId: unit.id,
                      patientName: cmForm.patientName,
                      medicalRecordNo: cmForm.medicalRecordNo,
                      patientAge: cmForm.patientAge,
                      patientGender: cmForm.patientGender,
                      patientBloodGroup: cmForm.patientBloodGroup,
                      hospitalLocation: cmForm.hospitalLocation,
                      doctorName: cmForm.doctorName,
                      financialAction: cmForm.financialAction,
                      price: 0,
                      crossMatchResult: cmForm.crossMatchResult,
                      notes: cmForm.notes,
                    });
                    if (ok) {
                      setShowCrossMatchModal(false);
                    }
                  } else {
                    // Fallback to onOpenIssueModal
                    setShowCrossMatchModal(false);
                    onOpenIssueModal(unit);
                  }
                } catch (err: any) {
                  alert(err.message ? translateText(err.message) : tx("حدث خطأ أثناء حفظ الفحص", "Error occurred while saving cross-match test"));
                } finally {
                  setSubmittingTest(false);
                }
              }}
              style={{ padding: "22px 24px" }}
            >
              {/* Patient Blood Group Selection in Modal */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.86rem", color: "#334155" }}>
                  {tx("فصيلة دم المريض (Patient ABO / Rh) *", "Patient ABO / Rh *")}
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: "6px" }}>
                  {bloodGroups.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setCmForm({ ...cmForm, patientBloodGroup: bg })}
                      style={{
                        padding: "8px 2px",
                        borderRadius: "8px",
                        border: cmForm.patientBloodGroup === bg ? "2px solid #4338ca" : "1px solid #e2e8f0",
                        background: cmForm.patientBloodGroup === bg ? "rgba(67, 56, 202, 0.12)" : "#f8fafc",
                        color: cmForm.patientBloodGroup === bg ? "#4338ca" : "#334155",
                        fontWeight: "900",
                        fontSize: "0.95rem",
                        cursor: "pointer",
                      }}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              </div>

              {/* Patient Name & Medical Record */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("اسم المريض الكامل *", "Full Patient Name *")}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={tx("مثال: أحمد محمود السيد", "e.g. John Doe")}
                    value={cmForm.patientName}
                    onChange={(e) => setCmForm({ ...cmForm, patientName: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("الرقم الطبي / رقم التذكرة", "Medical Record # / Ticket #")}
                  </label>
                  <input
                    type="text"
                    placeholder="MRN-XXXXX"
                    value={cmForm.medicalRecordNo}
                    onChange={(e) => setCmForm({ ...cmForm, medicalRecordNo: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Select Blood Bag from Available Stock */}
              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                  {tx("اختر كيس الدم من الثلاجة لإجراء فحص التطابق عليه *", "Select blood bag from refrigerator for cross-matching *")}
                </label>
                <select
                  required
                  value={cmForm.selectedUnitId}
                  onChange={(e) => setCmForm({ ...cmForm, selectedUnitId: Number(e.target.value) })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.88rem",
                    fontWeight: "600",
                    background: "#ffffff",
                    boxSizing: "border-box",
                  }}
                >
                  <option value={0}>{tx("-- اختر كيس دم متاح من الثلاجة --", "-- Select available blood bag from refrigerator --")}</option>
                  {units
                    .filter((u) => u.status === "AVAILABLE")
                    .map((u) => {
                      const unitIsPlasma = isPlasmaComponent(u.component);
                      const isCompatible = unitIsPlasma
                        ? (plasmaDonorsMap[cmForm.patientBloodGroup] || []).includes(u.bloodGroup)
                        : (rbcDonorsMap[cmForm.patientBloodGroup] || []).includes(u.bloodGroup);
                      return (
                        <option key={u.id} value={u.id}>
                          {isCompatible ? "✓" : "⚠️"} #{u.bagNumber} — {u.bloodGroup} — {formatComponent(u.component)} {unitIsPlasma ? tx("(بلازما)", "(Plasma)") : ""}
                        </option>
                      );
                    })}
                </select>
              </div>

              {/* Instant Compatibility Check Indicator */}
              {(() => {
                const selectedUnit = units.find((u) => u.id === Number(cmForm.selectedUnitId));
                if (!selectedUnit) return null;

                const unitIsPlasma = isPlasmaComponent(selectedUnit.component);
                const isComp = unitIsPlasma
                  ? (plasmaDonorsMap[cmForm.patientBloodGroup] || []).includes(selectedUnit.bloodGroup)
                  : (rbcDonorsMap[cmForm.patientBloodGroup] || []).includes(selectedUnit.bloodGroup);

                return (
                  <div
                    style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      marginBottom: "16px",
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      border: isComp ? "1px solid #a7f3d0" : "1px solid #fecaca",
                      background: isComp ? "#ecfdf5" : "#fef2f2",
                      color: isComp ? "#065f46" : "#991b1b",
                    }}
                  >
                    <span style={{ fontSize: "1.4rem" }}>{isComp ? "✅" : "⚠️"}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: "800", fontSize: "0.9rem" }}>
                        {isComp ? (
                          unitIsPlasma
                            ? (isEn
                                ? `Approved Plasma Match: Bag (${selectedUnit.bloodGroup}) is immunologically compatible with patient (${cmForm.patientBloodGroup}) [AB is universal plasma donor]`
                                : `توافق بلازما معتمد: كيس البلازما (${selectedUnit.bloodGroup}) متوافق مناعياً مع المريض (${cmForm.patientBloodGroup}) [فصيلة AB معطي عام للبلازما]`)
                            : (isEn
                                ? `Approved Match: Blood Bag (${selectedUnit.bloodGroup}) is immunologically compatible with patient (${cmForm.patientBloodGroup})`
                                : `توافق فصيلي معتمد: كيس الدم (${selectedUnit.bloodGroup}) متوافق مناعياً مع فصيلة المريض (${cmForm.patientBloodGroup})`)
                        ) : (
                          unitIsPlasma
                            ? (isEn
                                ? `DANGEROUS PLASMA INCOMPATIBILITY: Bag (${selectedUnit.bloodGroup}) contains antibodies attacking patient (${cmForm.patientBloodGroup})! Plasma rule: AB gives to all, while A, B, and O give only to their identical ABO type.`
                                : `تحذير خطير - عدم توافق بلازما: كيس بلازما (${selectedUnit.bloodGroup}) غير متوافق مناعياً مع المريض (${cmForm.patientBloodGroup})! (قاعدة البلازما: AB معطي عام، بينما فصائل A و B و O تعطي فقط لنفس فصيلتها).`)
                            : (isEn
                                ? `Incompatibility Warning: Blood Bag (${selectedUnit.bloodGroup}) is NOT compatible with patient (${cmForm.patientBloodGroup})!`
                                : `تحذير عدم تطابق: كيس الدم (${selectedUnit.bloodGroup}) غير متوافق مع المريض (${cmForm.patientBloodGroup})!`)
                        )}
                      </div>
                      <div style={{ fontSize: "0.78rem", opacity: 0.85, marginTop: "2px" }}>
                        {tx("رقم الكيس: ", "Bag #: ")}#{selectedUnit.bagNumber} | {tx("المشتق: ", "Component: ")}{formatComponent(selectedUnit.component)} | {tx("الفصيلة: ", "Group: ")}{selectedUnit.bloodGroup}
                        {unitIsPlasma && <span style={{ marginRight: "6px", color: "#b45309", fontWeight: "700" }}> — {tx("نوع التقييم: فحص توافق البلازما والكرايو", "Assessment: Plasma / Cryo Compatibility")}</span>}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Cross Match Result & Doctor */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("نتيجة فحص التوافق والمطابقة المجهري *", "Microscopic Cross-Match Result *")}
                  </label>
                  <select
                    value={cmForm.crossMatchResult}
                    onChange={(e) => setCmForm({ ...cmForm, crossMatchResult: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: cmForm.crossMatchResult === "INCOMPATIBLE" ? "2px solid #ef4444" : "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      fontWeight: "700",
                      background: cmForm.crossMatchResult === "COMPATIBLE" ? "#ecfdf5" : "#fef2f2",
                      color: cmForm.crossMatchResult === "COMPATIBLE" ? "#065f46" : "#991b1b",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="COMPATIBLE">{tx("✓ متوافق تماماً (Compatible - سالب التراص)", "✓ Compatible (No Agglutination)")}</option>
                    <option value="INCOMPATIBLE">{tx("✕ غير متوافق (Incompatible - موجب التراص)", "✕ Incompatible (Agglutination Detected)")}</option>
                    <option value="EMERGENCY_UNMATCHED">{tx("⚡ طوارئ قصوى (Emergency Unmatched)", "⚡ Emergency Unmatched")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("الطبيب / أخصائي المعمل القائم بالفحص", "Testing Physician / Lab Specialist")}
                  </label>
                  <input
                    type="text"
                    value={cmForm.doctorName}
                    onChange={(e) => setCmForm({ ...cmForm, doctorName: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Alert when INCOMPATIBLE is selected */}
              {cmForm.crossMatchResult === "INCOMPATIBLE" && (
                <div
                  style={{
                    backgroundColor: "#fff1f2",
                    border: "2px solid #f43f5e",
                    color: "#9f1239",
                    padding: "12px 16px",
                    borderRadius: "10px",
                    fontSize: "0.85rem",
                    lineHeight: "1.5",
                    marginBottom: "16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <span style={{ fontSize: "1.4rem" }}>⛔</span>
                  <div>
                    <strong>{tx("أمان بنك الدم وبروتوكول منع الصرف:", "Blood Bank Safety & Block Protocol:")}</strong>
                    <div>
                      {tx("بما أن النتيجة غير متوافق، لن يتم صرف كيس الدم للمريض ولن يُدرج في الصرف. سيظل الكيس متاحاً لمريض آخر متوافق.", "Since result is INCOMPATIBLE, this bag will NOT be dispensed to the patient and will remain available for another compatible patient.")}
                    </div>
                  </div>
                </div>
              )}

              {/* Hospital Location & Notes */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("موقع المريض / القسم", "Patient Ward / Location")}
                  </label>
                  <input
                    type="text"
                    placeholder={tx("مثال: العمليات / الرعاية المركزة", "e.g. OR / ICU")}
                    value={cmForm.hospitalLocation}
                    onChange={(e) => setCmForm({ ...cmForm, hospitalLocation: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.84rem", color: "#334155" }}>
                    {tx("ملاحظات الفحص السريري", "Clinical Cross-Match Notes")}
                  </label>
                  <input
                    type="text"
                    placeholder={tx("أي ملاحظات معملية إضافية...", "Any additional lab notes...")}
                    value={cmForm.notes}
                    onChange={(e) => setCmForm({ ...cmForm, notes: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #f1f5f9", paddingTop: "16px" }}>
                <button
                  type="button"
                  onClick={() => setShowCrossMatchModal(false)}
                  className="btn"
                  style={{
                    backgroundColor: "#f1f5f9",
                    color: "#475569",
                    border: "1px solid #cbd5e1",
                    padding: "9px 18px",
                    borderRadius: "8px",
                    fontWeight: "700",
                    fontSize: "0.88rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("إلغاء", "Cancel")}
                </button>

                <button
                  type="submit"
                  disabled={submittingTest}
                  className="btn"
                  style={{
                    backgroundColor: "#4338ca",
                    color: "#ffffff",
                    border: "none",
                    padding: "9px 24px",
                    borderRadius: "8px",
                    fontWeight: "800",
                    fontSize: "0.88rem",
                    cursor: submittingTest ? "not-allowed" : "pointer",
                    boxShadow: "0 3px 10px rgba(67, 56, 202, 0.3)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  {submittingTest ? tx("جارٍ تسجيل الفحص...", "Recording Test...") : tx("✓ حفظ واعتماد فحص التوافق", "✓ Save & Approve Cross-Match")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: تعديل فحص التوافق والمطابقة المجهرية (Edit Modal) */}
      {/* ======================================================== */}
      {editModalOpen && editingTest && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.7)",
            zIndex: 1600,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            backdropFilter: "blur(4px)",
            direction: "rtl",
            fontFamily: "var(--font-cairo), Cairo, sans-serif",
          }}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              width: "100%",
              maxWidth: "600px",
              borderRadius: "14px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
              overflow: "hidden",
              border: "1px solid #e2e8f0",
            }}
          >
            {/* Header */}
            <div
              style={{
                background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                color: "#ffffff",
                padding: "14px 20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "1.2rem" }}>✏️</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800" }}>
                    {tx("تعديل فحص التوافق والمطابقة السريرية", "Edit Clinical Cross-Match Record")}
                  </h3>
                  <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                    {tx("رقم الفحص: ", "Test ID: ")}<code style={{ color: "#38bdf8", fontWeight: "bold" }}>{editingTest.number}</code> | {tx("كيس الدم: ", "Bag #: ")}#{editingTest.bagNumber}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  fontSize: "1.2rem",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveEdit} style={{ padding: "18px 20px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                {/* اسم المريض */}
                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("اسم المريض / الحالة *", "Patient Name / Case *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.patientName}
                    onChange={(e) => setEditFormData({ ...editFormData, patientName: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* فصيلة المريض */}
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("فصيلة دم المريض *", "Patient Blood Group *")}
                  </label>
                  <select
                    value={editFormData.patientBloodGroup}
                    onChange={(e) => setEditFormData({ ...editFormData, patientBloodGroup: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      boxSizing: "border-box",
                    }}
                  >
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                {/* نتيجة التوافق والمطابقة المجهرية */}
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "800", color: "#0f172a", marginBottom: "4px" }}>
                    {tx("نتيجة فحص التوافق (Cross-Match) *", "Cross-Match Result *")}
                  </label>
                  <select
                    value={editFormData.crossMatchResult}
                    onChange={(e) => setEditFormData({ ...editFormData, crossMatchResult: e.target.value as any })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: editFormData.crossMatchResult === "COMPATIBLE" ? "2px solid #059669" : "2px solid #dc2626",
                      backgroundColor: editFormData.crossMatchResult === "COMPATIBLE" ? "#ecfdf5" : "#fef2f2",
                      color: editFormData.crossMatchResult === "COMPATIBLE" ? "#065f46" : "#991b1b",
                      fontSize: "0.85rem",
                      fontWeight: "800",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="COMPATIBLE">{tx("✓ متوافق تماماً (معتمد للصرف)", "✓ Compatible (Approved for Issue)")}</option>
                    <option value="INCOMPATIBLE">{tx("❌ غير متوافق (استبعاد الكيس)", "❌ Incompatible (Exclude Bag)")}</option>
                    <option value="EMERGENCY_UNMATCHED">{tx("⚠️ طوارئ غير مفحوص", "⚠️ Emergency Unmatched")}</option>
                  </select>
                </div>

                {/* {tx("الطبيب المعالج", "Attending Physician")} */}
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("الطبيب المعالج", "Attending Physician")}
                  </label>
                  <input
                    type="text"
                    value={editFormData.doctorName}
                    onChange={(e) => setEditFormData({ ...editFormData, doctorName: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* العنبر / القسم */}
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("القسم / العنبر الداخلي", "Inpatient Ward / Dept")}
                  </label>
                  <input
                    type="text"
                    value={editFormData.hospitalLocation}
                    onChange={(e) => setEditFormData({ ...editFormData, hospitalLocation: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* القائم بالفحص / الفني */}
                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("أخصائي / فني بنك الدم القائم بالفحص", "Blood Bank Specialist / Tech")}
                  </label>
                  <input
                    type="text"
                    value={editFormData.testedBy}
                    onChange={(e) => setEditFormData({ ...editFormData, testedBy: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* الملاحظات المخبرية */}
                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("ملاحظات الفحص والسبب السريري", "Clinical Cross-Match Notes & Reason")}
                  </label>
                  <textarea
                    rows={2}
                    value={editFormData.notes}
                    onChange={(e) => setEditFormData({ ...editFormData, notes: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.85rem",
                      resize: "vertical",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* تنبيه تحذيري عند تغيير الحالة إلى غير متوافق */}
              {editFormData.crossMatchResult === "INCOMPATIBLE" && (
                <div style={{ padding: "8px 12px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "6px", color: "#991b1b", fontSize: "0.75rem", marginBottom: "14px", fontWeight: "700" }}>
                  {tx("⚠️ تنبيه: حفظ النتيجة كـ (غير متوافق) سيقوم فوراً بإلغاء حجز الكيس وإعادته للرصيد المتاح بالثلاجة لمنع صرفه بالخطأ لهذا المريض.", "⚠️ Warning: Saving result as Incompatible will immediately release reservation and return the bag to available inventory to prevent accidental issue.")}
                </div>
              )}

              {/* Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #f1f5f9", paddingTop: "12px" }}>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  style={{
                    backgroundColor: "#f1f5f9",
                    color: "#475569",
                    border: "1px solid #cbd5e1",
                    padding: "7px 16px",
                    borderRadius: "6px",
                    fontWeight: "700",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("إلغاء", "Cancel")}
                </button>

                <button
                  type="submit"
                  disabled={editSaving}
                  style={{
                    background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                    color: "#ffffff",
                    border: "none",
                    padding: "7px 20px",
                    borderRadius: "6px",
                    fontWeight: "800",
                    fontSize: "0.82rem",
                    cursor: editSaving ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 6px rgba(37, 99, 235, 0.25)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  {editSaving ? tx("جارٍ الحفظ...", "Saving...") : tx("✓ حفظ التعديلات", "✓ Save Changes")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

