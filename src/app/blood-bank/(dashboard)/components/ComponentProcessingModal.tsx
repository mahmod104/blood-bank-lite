"use client";

import React, { useState, useEffect } from "react";
import { processDonationBagAndComponents, getSerologyTestsList } from "@/actions/bloodBankActions";
import { getPreferredEmployeeName, isGenericActorTitle } from "@/lib/auditHelpers";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface ComponentProcessingModalProps {
  unit: any;
  defaultChemistName?: string;
  onClose: () => void;
  onSuccess: (units: any[], message: string) => void;
  /** Optional pre-loaded serology record for this unit's bag */
  serologyRecord?: any;
  /** Enable inline viral serology input & immediate release (for Blood Bank Lite unified lab) */
  allowInlineSerology?: boolean;
}

export default function ComponentProcessingModal({
  // Hook placed first
  unit,
  defaultChemistName,
  onClose,
  onSuccess,
  serologyRecord: serologyRecordProp,
  allowInlineSerology = false,
}: ComponentProcessingModalProps) {
  const { isEn, tx, formatComponent, translateText } = useBloodBankLanguage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Confirmed Blood Group
  const [confirmedBloodGroup, setConfirmedBloodGroup] = useState(
    unit?.bloodGroup && unit.bloodGroup !== "PENDING" ? unit.bloodGroup : "A+"
  );

  // Splitting components toggle
  const [separateComponents, setSeparateComponents] = useState(true);

  // Selected components
  const [selectedComponents, setSelectedComponents] = useState<
    ("PACKED_RBC" | "FFP" | "FP" | "PLATELETS" | "CRYO" | "CSP")[]
  >(["PACKED_RBC", "FFP", "PLATELETS"]);
  const [plateletBagsCount, setPlateletBagsCount] = useState<number>(1);

  // Serology: fetched from DB (or editable inline when allowInlineSerology=true)
  const [fetchedSerologyRecord, setFetchedSerologyRecord] = useState<any>(serologyRecordProp ?? null);
  const [serologyLoading, setSerologyLoading] = useState(!serologyRecordProp && !allowInlineSerology);
  const [inlineSerology, setInlineSerology] = useState<{
    hiv: "NEGATIVE" | "POSITIVE";
    hcv: "NEGATIVE" | "POSITIVE";
    hbsAg: "NEGATIVE" | "POSITIVE";
    syphilis: "NEGATIVE" | "POSITIVE";
  }>({
    hiv: "NEGATIVE",
    hcv: "NEGATIVE",
    hbsAg: "NEGATIVE",
    syphilis: "NEGATIVE",
  });
  const [releaseImmediately, setReleaseImmediately] = useState<boolean>(allowInlineSerology);

  useEffect(() => {
    if (serologyRecordProp) {
      setFetchedSerologyRecord(serologyRecordProp);
      setSerologyLoading(false);
      return;
    }
    // Fetch from server if not provided as prop
    getSerologyTestsList().then((res: any) => {
      const list: any[] = Array.isArray(res) ? res : (res?.data ?? []);
      const rec = list.find((t: any) => t.bagNumber === unit?.bagNumber) ?? null;
      setFetchedSerologyRecord(rec);
      setSerologyLoading(false);
    }).catch(() => setSerologyLoading(false));
  }, [unit?.bagNumber, serologyRecordProp]);

  const inlineAllNegative =
    inlineSerology.hiv === "NEGATIVE" &&
    inlineSerology.hcv === "NEGATIVE" &&
    inlineSerology.hbsAg === "NEGATIVE" &&
    inlineSerology.syphilis === "NEGATIVE";

  // Derived serology status & blood group
  const serologyStatus: "PASSED" | "FAILED" | "PENDING" = allowInlineSerology
    ? inlineAllNegative
      ? "PASSED"
      : "FAILED"
    : fetchedSerologyRecord?.resultStatus === "PASSED"
    ? "PASSED"
    : fetchedSerologyRecord?.resultStatus === "FAILED"
    ? "FAILED"
    : "PENDING";

  const serologyBloodGroup: string | null = allowInlineSerology
    ? null
    : fetchedSerologyRecord?.serologyBloodGroup && fetchedSerologyRecord.serologyBloodGroup !== "PENDING"
      ? fetchedSerologyRecord.serologyBloodGroup
      : null;

  const isBloodGroupMismatch = Boolean(
    serologyBloodGroup && confirmedBloodGroup && confirmedBloodGroup !== "PENDING" && serologyBloodGroup !== confirmedBloodGroup
  );

  const [chemistName, setChemistName] = useState(
    getPreferredEmployeeName(
      defaultChemistName,
      unit?.chemistName && !isGenericActorTitle(unit.chemistName)
        ? unit.chemistName
        : isEn ? "Component Lab Specialist" : "أخصائي معمل المشتقات"
    )
  );
  const [notes, setNotes] = useState("");

  const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  const isSagmBag =
    (unit?.component || "").toLowerCase().includes("sagm") ||
    (unit?.notes || "").toLowerCase().includes("sagm");
  const rbcExpiryDays = isSagmBag ? 42 : 35;

  const toggleComponent = (comp: "PACKED_RBC" | "FFP" | "FP" | "PLATELETS" | "CRYO" | "CSP") => {
    if (selectedComponents.includes(comp)) {
      if (selectedComponents.length === 1) {
        alert(tx("يجب اختيار مشتق واحد على الأقل، أو إلغاء تفعيل خيار فصل المشتقات لإبقاء الكيس كدم كامل.", "Select at least one component, or uncheck separation to keep as whole blood."));
        return;
      }
      setSelectedComponents(selectedComponents.filter((c) => c !== comp));
    } else {
      setSelectedComponents([...selectedComponents, comp]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedBloodGroup || confirmedBloodGroup === "PENDING") {
      setError(tx("يرجى اختيار وتأكيد فصيلة الدم المعتمدة من المعمل.", "Please select and confirm verified blood group from lab."));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await processDonationBagAndComponents({
        unitId: unit.id,
        confirmedBloodGroup,
        separateComponents,
        selectedComponents,
        plateletBagsCount: selectedComponents.includes("PLATELETS") ? plateletBagsCount : 1,
        chemistName,
        serologyStatus: serologyStatus === "PASSED" ? "PASSED" : "FAILED",
        releaseImmediately: allowInlineSerology ? releaseImmediately : undefined,
        inlineSerologyResults: allowInlineSerology ? inlineSerology : undefined,
        notes,
      });

      if (res.success && res.data) {
        onSuccess(res.data, res.message || tx("تم اعتماد الفصيلة وفصل المشتقات بنجاح!", "Blood group verified and components separated successfully!"));
        onClose();
      } else {
        setError(res.error || tx("تعذر معالجة وفصل الكيس.", "Failed to process and separate unit."));
      }
    } catch (err: any) {
      setError(err.message || tx("حدث خطأ غير متوقع أثناء معالجة الكيس.", "An unexpected error occurred while processing unit."));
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
          backgroundColor: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "720px",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 50px -12px rgba(0,0,0,0.3)",
          border: "2px solid #059669",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #065f46 0%, #059669 100%)",
            color: "white",
            padding: "18px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.5rem" }}>🔬</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800" }}>
                {tx("قسم المشتقات والمعمل: اعتماد الفصيلة وفصل المشتقات", "Component Processing & Fractionation Lab")}
              </h3>
              <small style={{ color: "#a7f3d0", fontSize: "0.75rem" }}>
                {tx("كيس الدم رقم:", "Bag Number:")} <strong>{unit?.bagNumber}</strong> &bull; {tx("المصدر:", "Source:")} {unit?.supplierName}
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "none",
              color: "white",
              borderRadius: "50%",
              width: "30px",
              height: "30px",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* Current Unit Info Strip */}
        <div
          style={{
            backgroundColor: "#f0fdf4",
            padding: "12px 24px",
            borderBottom: "1px solid #bbf7d0",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            fontSize: "0.82rem",
          }}
        >
          <div>
            <span>{tx("الحالة الحالية: ", "Current Status: ")}</span>
            <span style={{ backgroundColor: "#fef3c7", color: "#b45309", padding: "2px 8px", borderRadius: "10px", fontWeight: "800" }}>
              {unit?.status === "QUARANTINED" ? tx("تحت الحجر والفحص المعملي", "Under Quarantine & Lab Screening") : unit?.status}
            </span>
          </div>

          <div>
            <span>{tx("الفصيلة المبدئية: ", "Preliminary Blood Group: ")}</span>
            <span style={{ color: "#dc2626", fontWeight: "800" }}>
              {unit?.bloodGroup === "PENDING" ? tx("قيد الفحص (غير مؤكدة)", "Testing (Unconfirmed)") : unit?.bloodGroup}
            </span>
          </div>

          <div>
            <span>{tx("فصيلة السيرولوجي: ", "Serology ABO: ")}</span>
            {serologyLoading ? (
              <span style={{ color: "#64748b", fontWeight: "700" }}>...</span>
            ) : serologyBloodGroup ? (
              <span
                style={{
                  backgroundColor: isBloodGroupMismatch ? "#fee2e2" : "#dcfce7",
                  color: isBloodGroupMismatch ? "#b91c1c" : "#15803d",
                  border: `1px solid ${isBloodGroupMismatch ? "#fca5a5" : "#86efac"}`,
                  padding: "2px 8px",
                  borderRadius: "8px",
                  fontWeight: "900",
                }}
              >
                🧪 {serologyBloodGroup} {isBloodGroupMismatch ? "⚠️" : "✓"}
              </span>
            ) : (
              <span style={{ color: "#b45309", fontWeight: "700" }}>{tx("غير محددة", "Not Set")}</span>
            )}
          </div>

          <div>
            <span>{tx("النوع المسحوب: ", "Collected Type: ")}</span>
            <strong style={{ color: "#0f172a" }}>{formatComponent(unit?.component)}</strong>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "18px" }}>
          {error && (
            <div style={{ backgroundColor: "#fee2e2", border: "1px solid #ef4444", color: "#b91c1c", padding: "10px 14px", borderRadius: "8px", fontSize: "0.85rem" }}>
              {error}
            </div>
          )}

          {/* Step 1: Confirmed Blood Group */}
          <div style={{ backgroundColor: "#f8fafc", padding: "16px", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
            <label style={{ display: "block", fontSize: "0.88rem", fontWeight: "800", color: "#0f172a", marginBottom: "8px" }}>
              {tx("1. نتيجة فحص الفصيلة المعتمدة من المعمل (Confirmed Blood Group) *", "1. Confirmed Blood Group by Lab Testing *")}
            </label>
            <p style={{ margin: "0 0 10px", fontSize: "0.75rem", color: "#64748b" }}>
              {tx("بناءً على فحص أنابيب العينات (ABO Forward/Reverse & Rh Typing). سيتم تحديث ملف المتبرع بهذه الفصيلة.", "Based on tube testing (ABO Forward/Reverse & Rh Typing). Donor profile will be updated with this group.")}
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: "8px" }}>
              {bloodGroups.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setConfirmedBloodGroup(bg)}
                  style={{
                    padding: "10px 4px",
                    borderRadius: "10px",
                    border: confirmedBloodGroup === bg ? "2px solid #059669" : "1px solid #cbd5e1",
                    backgroundColor: confirmedBloodGroup === bg ? "#ecfdf5" : "#ffffff",
                    color: confirmedBloodGroup === bg ? "#065f46" : "#334155",
                    fontWeight: "900",
                    fontSize: "0.95rem",
                    cursor: "pointer",
                    boxShadow: confirmedBloodGroup === bg ? "0 2px 8px rgba(5, 150, 105, 0.2)" : "none",
                  }}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Component Separation */}
          <div style={{ backgroundColor: "#f8fafc", padding: "16px", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
              <div>
                <label style={{ fontSize: "0.88rem", fontWeight: "800", color: "#0f172a", display: "block" }}>
                  {tx("2. فصل المشتقات الطبية (Centrifuge Component Splitting)", "2. Component Fractionation (Centrifuge Splitting)")}
                </label>
                <small style={{ color: "#64748b", fontSize: "0.75rem" }}>
                  {tx("فصل الكيس الخام في السنترفيوج إلى عدة أكياس مشتقات مستقلة", "Centrifuge raw whole blood bag into separate clinical component bags")}
                </small>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "0.82rem", fontWeight: "700" }}>
                <input
                  type="checkbox"
                  checked={separateComponents}
                  onChange={(e) => setSeparateComponents(e.target.checked)}
                />
                <span>{tx("تفعيل فصل المشتقات", "Enable Component Fractionation")}</span>
              </label>
            </div>

            {separateComponents ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "12px" }}>
                {/* 1. RBCs */}
                <div
                  onClick={() => toggleComponent("PACKED_RBC")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("PACKED_RBC") ? "2px solid #be123c" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("PACKED_RBC") ? "#fff1f2" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("PACKED_RBC")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#9f1239" }}>
                      {tx("كرات دم حمراء مكدسة (Packed RBCs)", "Packed Red Blood Cells (Packed RBCs)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx(`صلاحية ${rbcExpiryDays} يوماً • ثلاجة (2°C إلى 6°C) • الكود: -RBC`, `${rbcExpiryDays}-day expiry • Refrigerator (2°C to 6°C) • Code: -RBC`)}
                    </small>
                  </div>
                </div>

                {/* 2. FFP */}
                <div
                  onClick={() => toggleComponent("FFP")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("FFP") ? "2px solid #0284c7" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("FFP") ? "#f0f9ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("FFP")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#0369a1" }}>
                      {tx("بلازما طازجة مجمدة (Fresh Frozen Plasma)", "Fresh Frozen Plasma (FFP)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx("صلاحية سنة • فريزر (-30°C) • الكود: -FFP", "1-year expiry • Freezer (-30°C) • Code: -FFP")}
                    </small>
                  </div>
                </div>

                {/* 2.5 FP - Frozen Plasma */}
                <div
                  onClick={() => toggleComponent("FP")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("FP") ? "2px solid #0d9488" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("FP") ? "#f0fdfa" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("FP")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#0f766e" }}>
                      {tx("بلازما مجمدة (Frozen Plasma - FP)", "Frozen Plasma (FP)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx("صلاحية سنة • فريزر (-30°C) • الكود: -FP", "1-year expiry • Freezer (-30°C) • Code: -FP")}
                    </small>
                  </div>
                </div>

                {/* 3. Platelets */}
                <div
                  onClick={() => toggleComponent("PLATELETS")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("PLATELETS") ? "2px solid #d97706" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("PLATELETS") ? "#fffbeb" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("PLATELETS")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#b45309" }}>
                      {tx("صفائح دموية مركزة (Platelets)", "Platelets Concentrate (PLT)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx("صلاحية 5 أيام • حاضنة وهزاز (22°C) • الكود: -PLT", "5-day expiry • Agitator & Incubator (22°C) • Code: -PLT")}
                    </small>
                  </div>
                </div>

                {/* 4. Cryo */}
                <div
                  onClick={() => toggleComponent("CRYO")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("CRYO") ? "2px solid #7c3aed" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("CRYO") ? "#f5f3ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("CRYO")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#6d28d9" }}>
                      {tx("كرايو راسب بارد (Cryoprecipitate)", "Cryoprecipitate (CRYO)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx("صلاحية سنة • فريزر (-30°C) • الكود: -CRYO", "1-year expiry • Freezer (-30°C) • Code: -CRYO")}
                    </small>
                  </div>
                </div>

                {/* 5. CSP - Cryosupernatant Plasma */}
                <div
                  onClick={() => toggleComponent("CSP")}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: selectedComponents.includes("CSP") ? "2px solid #0284c7" : "1px solid #cbd5e1",
                    backgroundColor: selectedComponents.includes("CSP") ? "#f0f9ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedComponents.includes("CSP")}
                    readOnly
                    style={{ marginTop: "3px" }}
                  />
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#0369a1" }}>
                      {tx("بلازما مروقة (CSP - Cryosupernatant)", "Cryo-Poor Plasma (CSP - Cryosupernatant)")}
                    </div>
                    <small style={{ color: "#64748b", fontSize: "0.72rem" }}>
                      {tx("خالية من الكرايو • فريزر (-30°C) • الكود: -CSP", "Cryo-poor • Freezer (-30°C) • Code: -CSP")}
                    </small>
                  </div>
                </div>

                {/* خيار جلسة الصفائح (من 4 إلى 6 أكياس صفائح من الجلسة الواحدة - Section 6.3) */}
                {selectedComponents.includes("PLATELETS") && (
                  <div
                    style={{
                      gridColumn: "span 2",
                      background: "#fef3c7",
                      border: "1px solid #fde68a",
                      borderRadius: "10px",
                      padding: "12px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "0.86rem", fontWeight: "800", color: "#92400e" }}>
                        {tx("🩸 عدد أكياس الصفائح المستخرجة من الجلسة (بند 6.3 - جلسة الصفائح)", "🩸 Platelet Bags Produced from Apheresis Session")}
                      </div>
                      <small style={{ color: "#b45309", fontSize: "0.76rem" }}>
                        {tx("يتم استخراج من 4 إلى 6 أكياس صفائح من الجلسة الواحدة (كل كيس يعادل 6 وحدات)", "4 to 6 platelet bags are extracted per session (each bag equals 6 units)")}
                      </small>
                    </div>
                    <select
                      value={plateletBagsCount}
                      onChange={(e) => setPlateletBagsCount(Number(e.target.value))}
                      style={{
                        padding: "6px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid #d97706",
                        fontWeight: "800",
                        background: "#ffffff",
                        color: "#92400e",
                        fontSize: "0.85rem",
                        cursor: "pointer",
                      }}
                    >
                      <option value={1}>{tx("كيس واحد (وحدة فردية)", "1 Bag (Single Unit)")}</option>
                      <option value={4}>{tx("4 أكياس صفائح (جلسة 24 وحدة)", "4 Bags (24 units session)")}</option>
                      <option value={5}>{tx("5 أكياس صفائح (جلسة 30 وحدة)", "5 Bags (30 units session)")}</option>
                      <option value={6}>{tx("6 أكياس صفائح (جلسة 36 وحدة)", "6 Bags (36 units session)")}</option>
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ padding: "10px", backgroundColor: "#ffffff", borderRadius: "8px", border: "1px dashed #cbd5e1", fontSize: "0.8rem", color: "#64748b" }}>
                {tx("ℹ️ سيتم إبقاء الكيس كـ دم كامل (Whole Blood) معتمد الفصيلة دون تفكيكه لمشتقات.", "ℹ️ Unit will remain as confirmed Whole Blood without separation into components.")}
              </div>
            )}
          </div>

          {/* Step 3: Serology Status — READ-ONLY from Serology Lab DB record */}
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                {tx("3. نتيجة الفحص الفيروسي الإلزامي (Serology)", "3. Mandatory Viral Screening Result (Serology)")}
              </label>
              {allowInlineSerology ? (
                <div style={{ padding: "10px 12px", borderRadius: "10px", backgroundColor: inlineAllNegative ? "#f0fdf4" : "#fef2f2", border: `2px solid ${inlineAllNegative ? "#16a34a" : "#dc2626"}`, display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                    {(
                      [
                        { key: "hiv", label: "HIV 1/2" },
                        { key: "hcv", label: "HCV Ab" },
                        { key: "hbsAg", label: "HBsAg" },
                        { key: "syphilis", label: "Syphilis" },
                      ] as const
                    ).map((test) => (
                      <div key={test.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#ffffff", padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.78rem", fontWeight: "800" }}>
                        <span>{test.label}</span>
                        <select
                          value={inlineSerology[test.key]}
                          onChange={(e) => setInlineSerology({ ...inlineSerology, [test.key]: e.target.value as "NEGATIVE" | "POSITIVE" })}
                          style={{
                            border: "none",
                            fontWeight: "900",
                            fontSize: "0.76rem",
                            color: inlineSerology[test.key] === "NEGATIVE" ? "#059669" : "#dc2626",
                            background: "transparent",
                            cursor: "pointer",
                          }}
                        >
                          <option value="NEGATIVE">{tx("سالب (-)", "Negative (-)")}</option>
                          <option value="POSITIVE">{tx("موجب (+)", "Positive (+)")}</option>
                        </select>
                      </div>
                    ))}
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", fontWeight: "800", color: "#065f46", cursor: "pointer" }}>
                    <input type="checkbox" checked={releaseImmediately} onChange={(e) => setReleaseImmediately(e.target.checked)} />
                    <span>{tx("✅ الإفراج الفوري عن المشتقات وإدخالها للرصيد المتاح مباشرة", "✅ Release components immediately into available stock")}</span>
                  </label>
                </div>
              ) : serologyLoading ? (
                <div style={{ padding: "10px 14px", borderRadius: "10px", backgroundColor: "#f8fafc", border: "1px dashed #cbd5e1", fontSize: "0.84rem", color: "#64748b", fontWeight: "600" }}>
                  ⏳ {tx("جارٍ تحميل نتيجة السيرولوجي...", "Loading serology result...")}
                </div>
              ) : serologyStatus === "PASSED" ? (
                <div style={{ padding: "10px 14px", borderRadius: "10px", backgroundColor: "#dcfce7", border: "2px solid #16a34a", fontSize: "0.84rem", color: "#15803d", fontWeight: "800", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span>✅ {tx("سلبي وسليم تماماً (-ve)", "Completely Negative & Safe (-ve)")}</span>
                    <span style={{ fontSize: "0.73rem", fontWeight: "600", opacity: 0.85 }}>
                      {tx("(Anti-HIV, HCV, HBsAg, Syphilis: Negative)", "(HIV, HCV, HBsAg, Syphilis: Negative)")}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", paddingTop: "4px", borderTop: "1px dashed rgba(21,128,61,0.3)" }}>
                    <span style={{ fontSize: "0.78rem", color: "#0f172a" }}>🧪 {tx("فصيلة السيرولوجي:", "Serology Blood Group:")}</span>
                    <span
                      style={{
                        backgroundColor: isBloodGroupMismatch ? "#fee2e2" : serologyBloodGroup ? "#ffffff" : "#fef9c3",
                        color: isBloodGroupMismatch ? "#b91c1c" : serologyBloodGroup ? "#065f46" : "#92400e",
                        border: `1.5px solid ${isBloodGroupMismatch ? "#dc2626" : serologyBloodGroup ? "#16a34a" : "#ca8a04"}`,
                        padding: "1px 10px",
                        borderRadius: "8px",
                        fontWeight: "900",
                        fontSize: "0.85rem",
                      }}
                    >
                      {serologyBloodGroup || tx("غير محددة", "Not Set")}
                    </span>
                    {serologyBloodGroup && (
                      <span style={{ fontSize: "0.75rem", fontWeight: "800", color: isBloodGroupMismatch ? "#dc2626" : "#15803d" }}>
                        {isBloodGroupMismatch
                          ? tx(`⚠️ تعارض مع المشتقات (${confirmedBloodGroup})`, `⚠️ Mismatch vs Components (${confirmedBloodGroup})`)
                          : tx("✓ متطابقة مع المشتقات", "✓ Matches Components")}
                      </span>
                    )}
                  </div>
                </div>
              ) : serologyStatus === "FAILED" ? (
                <div style={{ padding: "10px 14px", borderRadius: "10px", backgroundColor: "#fee2e2", border: "2px solid #dc2626", fontSize: "0.84rem", color: "#b91c1c", fontWeight: "800", display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div>⚠️ {tx("إيجابي / غير آمن (+ve) — ممنوع الفصل", "Reactive / Unsafe (+ve) — Processing Blocked")}</div>
                  {serologyBloodGroup && (
                    <div style={{ fontSize: "0.78rem", color: "#7f1d1d" }}>
                      🧪 {tx("فصيلة السيرولوجي:", "Serology ABO:")} <strong>{serologyBloodGroup}</strong>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ padding: "10px 14px", borderRadius: "10px", backgroundColor: "#fef9c3", border: "2px solid #ca8a04", fontSize: "0.84rem", color: "#92400e", fontWeight: "800", display: "flex", alignItems: "center", gap: "8px" }}>
                  ⏳ {tx("بانتظار نتيجة معمل السيرولوجي (PENDING)", "Awaiting Serology Lab Result (PENDING)")}
                </div>
              )}
              <p style={{ fontSize: "0.73rem", color: "#64748b", margin: "5px 0 0", fontStyle: "italic" }}>
                🔒 {tx("هذه النتيجة تلقائية من معمل السيرولوجي — لا يمكن تعديلها هنا", "Auto-populated from Serology Lab — read-only, cannot be overridden here")}
              </p>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                {tx("أخصائي المعمل المسؤول", "Responsible Lab Specialist")}
              </label>
              <input
                type="text"
                value={chemistName}
                onChange={(e) => setChemistName(e.target.value)}
                placeholder={tx("اسم الكيميائي المعتمد", "Certified Chemist Name")}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "0.85rem",
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
              {tx("ملاحظات وتفاصيل الفحص", "Test Notes & Details")}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tx("رقم دورة الطرد المركزي، رقم جهاز الإليزا، إلخ...", "Centrifuge cycle no, ELISA machine ID, etc...")}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.85rem",
              }}
            />
          </div>

          {/* Serology block warning — shown when not PASSED */}
          {serologyStatus !== "PASSED" && !serologyLoading && (
            <div style={{ padding: "12px 16px", borderRadius: "10px", backgroundColor: serologyStatus === "FAILED" ? "#fee2e2" : "#fef9c3", border: `2px solid ${serologyStatus === "FAILED" ? "#dc2626" : "#ca8a04"}`, fontSize: "0.84rem", color: serologyStatus === "FAILED" ? "#b91c1c" : "#92400e", fontWeight: "700" }}>
              {serologyStatus === "FAILED"
                ? tx("🚫 لا يمكن فصل هذا الكيس — نتيجة الفحص الفيروسي إيجابية. يجب إرسال الكيس للمحرقة عبر معمل السيرولوجي.", "🚫 Cannot process this unit — viral screening is Reactive (Positive). Unit must be discarded via the Serology Lab.")
                : tx("⏳ لا يمكن فصل هذا الكيس حتى يكتمل فحص السيرولوجي ويُعتمد بنتيجة سلبية. راجع معمل السيرولوجي.", "⏳ Cannot process this unit until serology screening is completed with a Negative result. Check with Serology Lab.")
              }
            </div>
          )}

          {/* Blood Group Mismatch block warning */}
          {isBloodGroupMismatch && !serologyLoading && (
            <div style={{ padding: "12px 16px", borderRadius: "10px", backgroundColor: "#fee2e2", border: "2px solid #dc2626", fontSize: "0.84rem", color: "#b91c1c", fontWeight: "800" }}>
              🚫 {tx(
                `تعارض في فصيلة الدم (Double-Check Mismatch)! الفصيلة المختارة في المشتقات (${confirmedBloodGroup}) لا تطابق فصيلة معمل السيرولوجي (${serologyBloodGroup}). يرجى مراجعة التحليل في السيرولوجي أو المشتقات قبل الاعتماد.`,
                `ABO Double-Check Mismatch! Selected Components Blood Group (${confirmedBloodGroup}) does not match Serology Lab (${serologyBloodGroup}). Re-test and resolve before confirming.`
              )}
            </div>
          )}

          {/* Submit Buttons */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid #f1f5f9", paddingTop: "14px" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                backgroundColor: "#f1f5f9",
                border: "none",
                padding: "8px 18px",
                borderRadius: "8px",
                color: "#475569",
                fontWeight: "700",
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >{tx("إلغاء", "Cancel")}</button>
            <button
              type="submit"
              disabled={loading || (!allowInlineSerology && serologyStatus !== "PASSED") || serologyLoading || isBloodGroupMismatch}
              title={
                isBloodGroupMismatch
                  ? tx("يوجد تعارض بين فصيلة المشتقات وفصيلة السيرولوجي", "Blood group mismatch with Serology Lab")
                  : !allowInlineSerology && serologyStatus !== "PASSED"
                  ? tx("يجب اعتماد نتيجة السيرولوجي سلبية أولاً", "Serology must be PASSED before component processing")
                  : undefined
              }
              style={{
                background: (!allowInlineSerology && serologyStatus !== "PASSED") || isBloodGroupMismatch
                  ? "linear-gradient(135deg, #94a3b8 0%, #64748b 100%)"
                  : serologyStatus === "FAILED"
                  ? "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)"
                  : "linear-gradient(135deg, #059669 0%, #047857 100%)",
                border: "none",
                padding: "8px 24px",
                borderRadius: "8px",
                color: "#ffffff",
                fontWeight: "800",
                fontSize: "0.88rem",
                cursor: ((!allowInlineSerology && serologyStatus !== "PASSED") || isBloodGroupMismatch) ? "not-allowed" : "pointer",
                boxShadow: ((!allowInlineSerology && serologyStatus !== "PASSED") || isBloodGroupMismatch) ? "none" : "0 4px 12px rgba(5, 150, 105, 0.35)",
                opacity: ((!allowInlineSerology && serologyStatus !== "PASSED") || isBloodGroupMismatch) ? 0.6 : 1,
              }}
            >
              {loading
                ? tx("جاري الحفظ والاعتماد...", "Saving & verifying...")
                : serologyStatus === "FAILED" && allowInlineSerology
                ? tx("اعتماد النتيجة الإيجابية وإعدام الكيس 🗑️", "Confirm Reactive Result & Discard 🗑️")
                : isEn
                ? `Verify Blood Group (${confirmedBloodGroup}) & Separate to Inventory 🔬`
                : `اعتماد السيرولوجي والفصيلة (${confirmedBloodGroup}) وفصل المشتقات 🔬`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

