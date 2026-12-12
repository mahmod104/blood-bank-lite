"use client";

import { useState, useMemo } from "react";
import { updateBloodUnit } from "@/actions/bloodBankActions";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface UnitReservationModalProps {
  patientCase: any;
  units: any[];
  onClose: () => void;
  onSuccess: (unit: any, msg: string) => void;
}

export default function UnitReservationModal({
  patientCase,
  units = [],
  onClose,
  onSuccess,
}: UnitReservationModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [loading, setLoading] = useState(false);
  const [selectedBagId, setSelectedBagId] = useState<number | null>(null);
  const [reservationNotes, setReservationNotes] = useState(
    isEn ? `Reserved for patient ${patientCase?.patientName || ""} (Order #${patientCase?.caseNumber || ""})` : `محجوز للمريض ${patientCase?.patientName || ""} (طلب رقم ${patientCase?.caseNumber || ""})`
  );

  // الأكياس المتاحة في المخزون
  const availableUnits = useMemo(() => {
    return units.filter((u) => u.status === "AVAILABLE");
  }, [units]);

  // الترشيح التلقائي الطبي حسب الفصيلة والمشتق
  const patientGroup = patientCase?.bloodGroup || "O+";
  const requestedComp = patientCase?.requestedComponent || "";

  const isReqPlasma =
    (requestedComp || "").toLowerCase().includes("plasma") ||
    (requestedComp || "").toLowerCase().includes("ffp") ||
    (requestedComp || "").toLowerCase().includes("fp") ||
    (requestedComp || "").toLowerCase().includes("كرايو") ||
    (requestedComp || "").toLowerCase().includes("بلازما");

  const matchingUnits = useMemo(() => {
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

    return availableUnits.filter((u) => {
      const uComp = (u.component || "").toLowerCase();
      const uIsPlasma =
        uComp.includes("plasma") ||
        uComp.includes("ffp") ||
        uComp.includes("fp") ||
        uComp.includes("بلازما") ||
        uComp.includes("كرايو") ||
        uComp.includes("cryo");

      if (isReqPlasma) {
        if (!uIsPlasma) return false;
        const allowed = plasmaDonorsMap[patientGroup] || [patientGroup];
        return allowed.includes(u.bloodGroup);
      } else {
        if (uIsPlasma) return false;
        const allowed = rbcDonorsMap[patientGroup] || [patientGroup];
        return allowed.includes(u.bloodGroup);
      }
    });
  }, [availableUnits, patientGroup, requestedComp, isReqPlasma]);

  const handleConfirmReservation = async () => {
    if (!selectedBagId) {
      alert(tx("يرجى اختيار كيس دم من القائمة لحجزه للمريض", "Please select a blood unit from the list to reserve for the patient"));
      return;
    }

    const selectedUnit = units.find((u) => u.id === selectedBagId);
    if (!selectedUnit) return;

    setLoading(true);
    try {
      const res = await updateBloodUnit(selectedBagId, {
        status: "RESERVED",
        notes: `${selectedUnit.notes ? selectedUnit.notes + " | " : ""}${reservationNotes}`,
      });

      if (res.success) {
        onSuccess(
          selectedUnit,
          isEn ? `Unit (${selectedUnit.bagNumber}) successfully reserved for patient (${patientCase?.patientName})` : `تم بنجاح حجز الكيس (${selectedUnit.bagNumber}) لصالح المريض (${patientCase?.patientName})`
        );
      } else {
        alert(res.error || tx("فشل حجز الكيس", "Failed to reserve unit"));
      }
    } catch {
      alert(tx("حدث خطأ أثناء تنفيذ عملية الحجز", "An error occurred while executing reservation"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.7)",
        zIndex: 2200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          width: "100%",
          maxWidth: "750px",
          borderRadius: "16px",
          boxShadow: "0 25px 60px rgba(0,0,0,0.3)",
          overflow: "hidden",
          border: "1px solid #cbd5e1",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
            color: "#ffffff",
            padding: "14px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.4rem" }}>🏷️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "800" }}>
                {tx("حجز كيس دم من المخزون (Reserve Unit for Patient)", "Reserve Blood Unit for Patient")}
              </h3>
              <span style={{ fontSize: "0.8rem", opacity: 0.9 }}>
                {tx("تخصيص وحجز وحدة دم مطابقة للمريض:", "Allocate and reserve matching unit for patient:")} {patientCase?.patientName} ({patientGroup})
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "none",
              color: "#ffffff",
              width: "28px",
              height: "28px",
              borderRadius: "50%",
              cursor: "pointer",
              fontWeight: "bold",
            }}
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: "20px 24px" }}>
          {/* Patient summary badge */}
          <div
            style={{
              backgroundColor: "#f0f9ff",
              border: "1px solid #bae6fd",
              borderRadius: "10px",
              padding: "10px 16px",
              marginBottom: "16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <div>
              <span style={{ fontSize: "0.82rem", color: "#0369a1", fontWeight: "700" }}>{tx("المريض:", "Patient:")} </span>
              <strong style={{ color: "#0f172a" }}>{patientCase?.patientName}</strong>
              <span style={{ margin: "0 8px", color: "#cbd5e1" }}>|</span>
              <span style={{ fontSize: "0.82rem", color: "#0369a1", fontWeight: "700" }}>{tx("الطلب:", "Order:")} </span>
              <strong>{patientCase?.caseNumber}</strong>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  backgroundColor: "#dc2626",
                  color: "#ffffff",
                  padding: "3px 10px",
                  borderRadius: "6px",
                  fontWeight: "900",
                  fontSize: "0.95rem",
                }}
              >
                {tx("فصيلة المريض:", "Patient Group:")} {patientGroup}
              </span>
              <span
                style={{
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  padding: "3px 10px",
                  borderRadius: "6px",
                  fontWeight: "800",
                  fontSize: "0.85rem",
                }}
              >
                {patientCase?.requestedComponent}
              </span>
            </div>
          </div>

          <h4 style={{ margin: "0 0 10px", fontSize: "0.92rem", fontWeight: "800", color: "#334155" }}>
            {tx("اختر كيس دم من الوحدات المطابقة المتاحة في الثلاجة", "Select a blood unit from matching units in refrigerator")} ({matchingUnits.length} {tx("كيس متاح", "available units")}):
          </h4>

          {matchingUnits.length === 0 ? (
            <div
              style={{
                backgroundColor: "#fff1f2",
                border: "1px dashed #f43f5e",
                borderRadius: "10px",
                padding: "20px",
                textAlign: "center",
                color: "#be123c",
                fontWeight: "700",
              }}
            >
              {tx("⚠️ لا توجد أكياس مطابقة متاحة حالياً في المخزون لنفس الفصيلة والمشتق المطلوب.", "⚠️ No matching units currently available in stock for the requested group and component.")}
            </div>
          ) : (
            <div style={{ maxHeight: "240px", overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: "10px", marginBottom: "16px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.84rem" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                    <th style={{ padding: "8px 12px" }}>{tx("اختيار", "Select")}</th>
                    <th style={{ padding: "8px 12px" }}>{tx("رقم الكيس", "Bag Number")}</th>
                    <th style={{ padding: "8px 12px" }}>{tx("رقم اللاين / التيوب", "Line / Tube No.")}</th>
                    <th style={{ padding: "8px 12px" }}>{tx("الفصيلة", "Blood Group")}</th>
                    <th style={{ padding: "8px 12px" }}>{tx("المشتق", "Component")}</th>
                    <th style={{ padding: "8px 12px" }}>{tx("تاريخ الانتهاء", "Expiry Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingUnits.map((u) => {
                    const isSelected = selectedBagId === u.id;
                    return (
                      <tr
                        key={u.id}
                        onClick={() => setSelectedBagId(u.id)}
                        style={{
                          borderBottom: "1px solid #f1f5f9",
                          backgroundColor: isSelected ? "#e0f2fe" : "transparent",
                          cursor: "pointer",
                        }}
                      >
                        <td style={{ padding: "8px 12px", textAlign: "center" }}>
                          <input
                            type="radio"
                            name="selectedBag"
                            checked={isSelected}
                            onChange={() => setSelectedBagId(u.id)}
                          />
                        </td>
                        <td style={{ padding: "8px 12px", fontWeight: "800", color: "#0284c7" }}>
                          #{u.bagNumber}
                        </td>
                        <td style={{ padding: "8px 12px" }}>
                          {u.lineNo ? (
                            <span style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.78rem" }}>
                              🏷️ {u.lineNo}
                            </span>
                          ) : (
                            <span style={{ color: "#94a3b8" }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: "8px 12px" }}>
                          <span
                            style={{
                              backgroundColor: "#fee2e2",
                              color: "#b91c1c",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontWeight: "900",
                            }}
                          >
                            {u.bloodGroup}
                          </span>
                        </td>
                        <td style={{ padding: "8px 12px", fontWeight: "600" }}>{formatComponent(u.component)}</td>
                        <td style={{ padding: "8px 12px", color: "#d97706", fontWeight: "700" }}>
                          {new Date(u.expiryDate).toLocaleDateString("ar-EG")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Notes */}
          <div style={{ marginBottom: "18px" }}>
            <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>
              {tx("ملاحظات حجز الكيس:", "Reservation Notes:")}
            </label>
            <input
              type="text"
              value={reservationNotes}
              onChange={(e) => setReservationNotes(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.88rem",
              }}
            />
          </div>

          {/* Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "14px" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "8px 18px",
                backgroundColor: "#f1f5f9",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                fontWeight: "700",
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >{tx("إلغاء", "Cancel")}</button>

            <button
              type="button"
              onClick={handleConfirmReservation}
              disabled={loading || !selectedBagId}
              style={{
                padding: "8px 22px",
                backgroundColor: selectedBagId ? "#0284c7" : "#94a3b8",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.88rem",
                cursor: selectedBagId ? "pointer" : "not-allowed",
                boxShadow: "0 2px 8px rgba(2, 132, 199, 0.3)",
              }}
            >
              {loading ? tx("جاري الحجز...", "Reserving...") : tx("🏷️ تأكيد حجز الكيس للمريض", "🏷️ Confirm Unit Reservation for Patient")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

