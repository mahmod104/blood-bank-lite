"use client";

import { useState } from "react";
import { DISPOSAL_REASONS, OFFICIAL_DISPOSAL_REASONS } from "../constants/bloodBankConstants";
import { getPreferredEmployeeName } from "@/lib/auditHelpers";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface DiscardModalProps {
  unit?: any;
  units?: any[];
  defaultChemistName?: string;
  onClose: () => void;
  onSubmit: (
    reason: string,
    chemist: string,
    department?: "DONATION" | "COMPONENTS" | "ISSUE",
    targetUnitId?: number
  ) => Promise<void>;
  loading: boolean;
}

export default function DiscardModal({ unit, units = [], defaultChemistName, onClose, onSubmit, loading }: DiscardModalProps) {
  const { isEn, tx, formatComponent, translateText } = useBloodBankLanguage();

  const [selectedUnitId, setSelectedUnitId] = useState<number>(() => {
    return unit?.id || (units && units[0]?.id) || 0;
  });

  const activeUnit = unit || (units && units.find((u) => u.id === selectedUnitId)) || null;

  const [department, setDepartment] = useState<"DONATION" | "COMPONENTS" | "ISSUE">("ISSUE");
  const [reason, setReason] = useState<string>(OFFICIAL_DISPOSAL_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [chemist, setChemist] = useState(
    getPreferredEmployeeName(defaultChemistName, isEn ? "Blood Bank Specialist" : "أخصائي بنك الدم")
  );

  const reasonsList = DISPOSAL_REASONS[department] || DISPOSAL_REASONS.ISSUE;

  const handleDeptChange = (dept: "DONATION" | "COMPONENTS" | "ISSUE") => {
    setDepartment(dept);
    if (DISPOSAL_REASONS[dept] && DISPOSAL_REASONS[dept].length > 0) {
      setReason(DISPOSAL_REASONS[dept][0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUnit) {
      alert(tx("يرجى اختيار كيس دم أولاً", "Please select a blood bag first"));
      return;
    }
    const finalReason = reason === "Others" || reason.includes("أخرى") ? customReason.trim() : reason;
    if (!finalReason) {
      alert(tx("يرجى توضيح سبب الإعدام الطبي", "Please clarify the medical disposal reason"));
      return;
    }
    await onSubmit(finalReason, chemist, department, activeUnit.id);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.65)",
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
          maxWidth: "580px",
          overflow: "hidden",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            background: "#fee2e2",
            borderBottom: "1px solid #fecaca",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.4rem" }}>🗑️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#991b1b" }}>
                {tx("محضر إعدام وإسقاط طبي لكيس دم / مشتق (Disposal)", "Medical Disposal & Waste Report (Disposal)")}
              </h3>
              <small style={{ color: "#b91c1c" }}>
                {tx("توثيق رسمي وفقاً لأسباب الإعدام المعتمدة في بنك الدم", "Official report complying with certified blood bank disposal criteria")}
              </small>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#991b1b" }}
          >
            ✕
          </button>
        </div>

        {/* Unit Selector if not preselected */}
        {!unit && units && units.length > 0 && (
          <div style={{ padding: "14px 24px", background: "#f1f5f9", borderBottom: "1px solid #e2e8f0" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "800", fontSize: "0.84rem", color: "#0f172a" }}>
              {tx("اختر كيس الدم المراد إعدامه من المخزون: *", "Select blood bag from inventory to discard: *")}
            </label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(Number(e.target.value))}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1.5px solid #cbd5e1",
                fontSize: "0.85rem",
                fontWeight: "700",
                backgroundColor: "#ffffff",
              }}
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  #{u.bagNumber} — {formatComponent(u.component)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Unit Info Summary */}
        {activeUnit && (
          <div style={{ padding: "14px 24px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "1rem" }}>
                  {tx("كيس رقم:", "Bag #:")} #{activeUnit.bagNumber}
                </div>
                <div style={{ fontSize: "0.82rem", color: "#64748b", marginTop: "2px" }}>
                  {tx("باركود:", "Barcode:")} {activeUnit.barcode} | {tx("التيوب:", "Tube:")} {activeUnit.lineNo || "—"} {activeUnit.lotNumber ? `| ${tx("لوت:", "Lot:")} ${activeUnit.lotNumber}` : ""}
                </div>
              </div>

              <div style={{ textAlign: isEn ? "right" : "left" }}>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: "8px",
                    background: "#fee2e2",
                    color: "#991b1b",
                    fontWeight: "900",
                    fontSize: "1.05rem",
                  }}
                >
                  {activeUnit.bloodGroup}
                </span>
                <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "2px", fontWeight: "700" }}>
                  {formatComponent(activeUnit.component)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: "22px" }}>
          {/* Department Selection */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "8px", fontWeight: "800", fontSize: "0.88rem", color: "#0f172a" }}>
              {tx("القسم المسؤول عن الإعدام الطبي *", "Responsible Department *")}
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
              <button
                type="button"
                onClick={() => handleDeptChange("DONATION")}
                style={{
                  padding: "8px",
                  borderRadius: "8px",
                  border: department === "DONATION" ? "2px solid #be123c" : "1px solid #cbd5e1",
                  background: department === "DONATION" ? "#ffe4e6" : "#ffffff",
                  color: department === "DONATION" ? "#9f1239" : "#475569",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                {tx("🩸 قسم التبرع", "🩸 Donation Dept.")}
              </button>

              <button
                type="button"
                onClick={() => handleDeptChange("COMPONENTS")}
                style={{
                  padding: "8px",
                  borderRadius: "8px",
                  border: department === "COMPONENTS" ? "2px solid #be123c" : "1px solid #cbd5e1",
                  background: department === "COMPONENTS" ? "#ffe4e6" : "#ffffff",
                  color: department === "COMPONENTS" ? "#9f1239" : "#475569",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                {tx("🧬 قسم المشتقات", "🧬 Components Dept.")}
              </button>

              <button
                type="button"
                onClick={() => handleDeptChange("ISSUE")}
                style={{
                  padding: "8px",
                  borderRadius: "8px",
                  border: department === "ISSUE" ? "2px solid #be123c" : "1px solid #cbd5e1",
                  background: department === "ISSUE" ? "#ffe4e6" : "#ffffff",
                  color: department === "ISSUE" ? "#9f1239" : "#475569",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                {tx("📤 قسم الصرف", "📤 Issuance Dept.")}
              </button>
            </div>
          </div>

          {/* Reason Selection */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "8px", fontWeight: "800", fontSize: "0.88rem", color: "#0f172a" }}>
              {tx("السبب المعتمد للإعدام الطبي *", "Approved Disposal Reason *")}
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "0.92rem",
                fontWeight: "700",
                color: "#991b1b",
                backgroundColor: "#fff",
              }}
            >
              {reasonsList.map((r) => (
                <option key={r} value={r}>
                  {translateText(r)}
                </option>
              ))}
            </select>
          </div>

          {(reason === "Others" || reason.includes("أخرى")) && (
            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "800", fontSize: "0.84rem", color: "#0f172a" }}>
                {tx("توضيح سبب الإعدام بدقة: *", "Specify Disposal Reason: *")}
              </label>
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={tx("مثال: عيب مصنعي في صمام الكيس أو تجلط جزئي...", "e.g. valve defect or partial clotting...")}
                required
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  border: "1.5px solid #f87171",
                  fontSize: "0.88rem",
                  fontWeight: "600",
                }}
              />
            </div>
          )}

          {/* Chemist / In-Charge */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "800", fontSize: "0.84rem", color: "#0f172a" }}>
              {tx("اسم الأخصائي / الفني المسؤول *", "Chemist / Technician In-Charge *")}
            </label>
            <input
              type="text"
              value={chemist}
              onChange={(e) => setChemist(e.target.value)}
              required
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "8px",
                border: "1.5px solid #cbd5e1",
                fontSize: "0.88rem",
                fontWeight: "700",
              }}
            />
          </div>

          {/* Legal statement */}
          <div
            style={{
              padding: "10px 14px",
              background: "#fff1f2",
              border: "1px dashed #fecdd3",
              borderRadius: "8px",
              fontSize: "0.78rem",
              color: "#9f1239",
              fontWeight: "700",
              marginBottom: "20px",
            }}
          >
            ⚖️ {tx("أقر أنا الأخصائي المسؤول بصحة بيانات الإعدام ومطابقتها للمعايير الطبية للنفايات الحيوية.", "I hereby certify the accuracy of the disposal report in compliance with biohazard medical waste standards.")}
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              style={{
                padding: "10px 20px",
                borderRadius: "10px",
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#475569",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              {tx("إلغاء", "Cancel")}
            </button>

            <button
              type="submit"
              disabled={loading}
              style={{
                padding: "10px 24px",
                borderRadius: "10px",
                border: "none",
                background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)",
                color: "#ffffff",
                fontWeight: "800",
                cursor: loading ? "not-allowed" : "pointer",
                boxShadow: "0 4px 12px rgba(220, 38, 38, 0.3)",
              }}
            >
              {loading ? tx("جاري التنفيذ...", "Processing...") : tx("تأكيد واعتماد الإعدام الطبي فوراً", "Confirm & Execute Disposal")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
