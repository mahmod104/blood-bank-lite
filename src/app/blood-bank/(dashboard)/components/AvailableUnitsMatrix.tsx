"use client";

import { useMemo, useState } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";
import { issueBloodUnit } from "@/actions/bloodBankActions";
import { discardBloodUnit } from "@/actions/bloodBankActions";

interface AvailableUnitsMatrixProps {
  units: any[];
  onSelectCell?: (component: string, bloodGroup: string) => void;
  onOpenIssue?: (unit: any) => void;
  onPrintBarcode?: (unit: any) => void;
  onDiscard?: (unitId: number, reason: string, department: string) => void;
  hospitalName?: string;
}

/**
 * Mapping from matrix component keys to the component strings used in units
 */
const componentKeyToString: Record<string, string> = {
  RBC_CPDA: "Packed Rbcs cpda",
  RBC_SAGM: "Packed Rbcs sagM",
  FFP: "FFP",
  FP: "FP",
  PLATELETS: "Platelets",
  CRYO: "CRYO",
  CSP: "CSP",
};

interface FilteredUnit {
  id: number;
  bagNumber: string;
  bloodGroup: string;
  component: string;
  volumeMl: number;
  expiryDate?: string;
  status: string;
  lineNo?: string;
  chemistName?: string;
  supplierName?: string;
}

/**
 * تحويل مصفوفة الأصفاد إلى وحدات ملفوفة للجدول
 */
const mapUnitForTable = (u: any): FilteredUnit => ({
  id: u.id,
  bagNumber: u.bagNumber || "—",
  bloodGroup: u.bloodGroup || "—",
  component: u.component || "—",
  volumeMl: u.volumeMl || 450,
  expiryDate: u.expiryDate,
  status: u.status || "—",
  lineNo: u.lineNo,
  chemistName: u.chemistName,
  supplierName: u.supplierName,
});

export default function AvailableUnitsMatrix({
  units = [],
  onSelectCell,
  onOpenIssue,
  onPrintBarcode,
  onDiscard,
  hospitalName,
}: AvailableUnitsMatrixProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const { isEn, tx, formatDate, formatDateTime } = useBloodBankLanguage();
  const resolvedHospitalName = hospitalName || (isEn ? "Central Blood Bank & Medical Components" : "بنك الدم المركزي والمشتقات الطبية");

  const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  // أقسام ومكونات الدم القياسية المعتمدة
  const productRows = [
    { key: "RBC_CPDA", label: isEn ? "RED BLOOD CELLS | CPDA-1" : "كرات دم حمراء | CPDA-1", match: (c: string) => c.includes("cpda") || (c.includes("rbc") && !c.includes("sagm")) },
    { key: "RBC_SAGM", label: isEn ? "RED BLOOD CELLS | CPD-SAGM (BUFFY COAT REMOVED)" : "كرات دم حمراء | CPD-SAGM (إزالة الصفائح)", match: (c: string) => c.includes("sagm") || c.includes("filter") || c.includes("irradiated") || (c.includes("مكدسة") && c.includes("sagm")) },
    { key: "FFP", label: isEn ? "FRESH FROZEN PLASMA | 24H | -30°C" : "بلازما طازجة مجمدة | 24H | -30°C", match: (c: string) => c.toUpperCase().includes("FFP") || (c.includes("بلازما") && c.includes("طازجة")) },
    { key: "FP", label: isEn ? "FROZEN PLASMA (FP) | -30°C" : "بلازما مجمدة (FP) | -30°C", match: (c: string) => (c.toUpperCase().includes("FP") && !c.toUpperCase().includes("FFP")) || (c.includes("بلازما") && !c.includes("طازجة")) },
    { key: "PLATELETS", label: isEn ? "PLATELETS CONCENTRATE | 22°C AGITATED" : "صفائح دموية مركزية | 22°C مهتزة", match: (c: string) => c.toLowerCase().includes("platelet") || c.includes("صفائح") },
    { key: "CRYO", label: isEn ? "CRYOPRECIPITATE (CRYO) | -30°C" : "كرايو (CRYO) | -30°C", match: (c: string) => c.toUpperCase().includes("CRYO") && !c.toUpperCase().includes("CSP") && !c.includes("supernatant") },
    { key: "CSP", label: isEn ? "CRYO SUPERNATANT PLASMA (CSP) | -30°C" : "بلازما راس كرايو (CSP) | -30°C", match: (c: string) => c.toUpperCase().includes("CSP") || c.toLowerCase().includes("supernatant") },
  ];

  // حالة التصفية: الفصيلة المختارة والمشتق المختار
  const [selectedBloodGroup, setSelectedBloodGroup] = useState<string>("ALL");
  const [selectedComponentKey, setSelectedComponentKey] = useState<string>("ALL");
  const [showUnitsTable, setShowUnitsTable] = useState<boolean>(false);

  // وحدات الرصيد الحي المتاح الصالح للاستخدام (استبعاد الأكياس المنتهية)
  const availableUnits = useMemo(() => {
    const now = new Date();
    return (Array.isArray(units) ? units : []).filter((u) => {
      if (!u || (u.status !== "AVAILABLE" && u.status !== "RESERVED" && u.status !== "COMPATIBLE")) return false;
      if (u.expiryDate && new Date(u.expiryDate) < now) return false;
      return true;
    });
  }, [units]);

  // تحديد اسم المشتق من المفتاح
  const getComponentName = (key: string): string => componentKeyToString[key] || (isEn ? "Component" : "مشتق");

  // فلتر الوحدات المعروضة في الجدول
  const filteredUnitsForTable = useMemo(() => {
    let filtered = [...availableUnits];

    // تصفية بالفصيلة
    if (selectedBloodGroup !== "ALL") {
      filtered = filtered.filter((u) => (u.bloodGroup || "").toUpperCase() === selectedBloodGroup);
    }

    // تصفية بالمشتق
    if (selectedComponentKey !== "ALL") {
      const compName = getComponentName(selectedComponentKey);
      filtered = filtered.filter((u) => (u.component || "").includes(selectedComponentKey) || (u.component || "").includes(compName));
    }

    return filtered;
  }, [availableUnits, selectedBloodGroup, selectedComponentKey]);

  // بناء شبكة المصفوفة
  const matrixData = useMemo(() => {
    const grid: Record<string, Record<string, number>> = {};
    const rowTotals: Record<string, number> = {};
    const colTotals: Record<string, number> = {};

    bloodGroups.forEach((bg) => {
      colTotals[bg] = 0;
    });

    productRows.forEach((p) => {
      grid[p.key] = {};
      rowTotals[p.key] = 0;
      bloodGroups.forEach((bg) => {
        grid[p.key][bg] = 0;
      });
    });

    availableUnits.forEach((u) => {
      const compStr = (u.component || "").toLowerCase();
      const bg = (u.bloodGroup || "").toUpperCase();

      if (!bloodGroups.includes(bg)) return;

      for (const p of productRows) {
        if (p.match(compStr)) {
          grid[p.key][bg] = (grid[p.key][bg] || 0) + 1;
          rowTotals[p.key] = (rowTotals[p.key] || 0) + 1;
          colTotals[bg] = (colTotals[bg] || 0) + 1;
          break;
        }
      }
    });

    const grandTotal = Object.values(rowTotals).reduce((a, b) => a + b, 0);

    return { grid, rowTotals, colTotals, grandTotal };
  }, [availableUnits]);

  const handlePrintMatrix = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const html = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8" />
          <title>${isEn ? "Available Units Matrix" : "مصفوفة الرصيد المتاح"} - ${resolvedHospitalName}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 18px; color: #0f172a; direction: rtl; }
            .header { border-bottom: 2px solid #be123c; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; }
            .title { font-size: 16px; font-weight: 800; color: #881337; margin: 0; }
            .sub { font-size: 11px; color: #64748b; margin: 2px 0 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10.5px; }
            th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: center; }
            th { background: #f8fafc; font-weight: 800; color: #1e293b; }
            .product-name { text-align: right; font-weight: 700; color: #0f172a; background: #fff1f2; }
            .total-col { background: #f1f5f9; font-weight: 800; }
            .grand-total { background: #fee2e2; font-weight: 900; color: #be123c; font-size: 11px; }
            .footer { margin-top: 18px; display: flex; justify-content: space-between; font-size: 10px; color: #475569; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1 class="title">${isEn ? "AVAILABLE UNITS MATRIX" : "AVAILABLE UNITS (مصفوفة الرصيد المتاح)"}</h1>
              <p class="sub">${resolvedHospitalName} — ${isEn ? "Inventory Date:" : "تاريخ الجرد:"} ${new Date().toLocaleString(isEn ? "en-US" : "ar-EG")}</p>
            </div>
            <div style="font-weight: 800; color: #be123c; font-size: 13px;">
              ${isEn ? "Total Available Units:" : "إجمالي الأكياس المتاحة:"} ${matrixData.grandTotal} ${isEn ? "bag(s)" : "كيس"}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 300px; text-align: ${isEn ? "left" : "right"};">${isEn ? "Blood Component" : "نوع المشتق الطبي (BLOOD COMPONENT)"}</th>
                ${bloodGroups.map((g) => `<th style="width: 48px;">${g}</th>`).join("")}
                <th style="width: 65px; background: #f1f5f9;">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              ${productRows
                .map((p) => {
                  const rTotal = matrixData.rowTotals[p.key] || 0;
                  return `
                    <tr>
                      <td class="product-name">${p.label}</td>
                      ${bloodGroups
                        .map((g) => {
                          const val = matrixData.grid[p.key]?.[g] || 0;
                          return `<td>${val > 0 ? `<strong>${val}</strong>` : `<span style="color:#cbd5e1;">-</span>`}</td>`;
                        })
                        .join("")}
                      <td class="total-col">${rTotal > 0 ? `<strong>${rTotal}</strong>` : "-"}</td>
                    </tr>
                  `;
                })
                .join("")}
              <tr class="grand-total">
                <td style="text-align: ${isEn ? "left" : "right"};">${isEn ? "TOTAL AVAILABLE UNITS" : "TOTAL AVAILABLE UNITS (إجمالي الفصائل)"}</td>
                ${bloodGroups.map((g) => `<td><strong>${matrixData.colTotals[g] || 0}</strong></td>`).join("")}
                <td style="background: #be123c; color: white;"><strong>${matrixData.grandTotal}</strong></td>
              </tr>
            </tbody>
          </table>

          <div class="footer">
            <div>${isEn ? "Printed by Central Blood Bank System — Accredited Lab Documentation" : "طُبع بواسطة منظومة بنك الدم المركزي — توثيق معملي معتمد"}</div>
            <div>${isEn ? "Blood Bank Officer Signature: .........................." : "توقيع مسؤول بنك الدم: .........................."}</div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  // handel اختيار خلية في المصفوفة
  const handleSelectCell = (componentLabel: string, bloodGroup: string) => {
    setSelectedBloodGroup(bloodGroup);
    setSelectedComponentKey("ALL");
    setShowUnitsTable(true);
    if (onSelectCell) onSelectCell(componentLabel, bloodGroup);
  };

  // زر عرض الكل لإلغاء التصفية
  const handleShowAll = () => {
    setSelectedBloodGroup("ALL");
    setSelectedComponentKey("ALL");
    setShowUnitsTable(false);
  };

  // Matrix section
  const matrixSection = (
    <div
      style={{
        background: "#ffffff",
        borderRadius: "10px",
        border: "1px solid #e2e8f0",
        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.02)",
        marginBottom: "10px",
        overflow: "hidden",
      }}
    >
      {/* Header bar */}
      <div
        style={{
          padding: "6px 12px",
          background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
          color: "#ffffff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "1.1rem" }}>📊</span>
          <div>
            <div style={{ fontSize: "0.84rem", fontWeight: "800", display: "flex", alignItems: "center", gap: "6px" }}>
              <span>{tx("مصفوفة الرصيد المتاح التفاعلية (AVAILABLE UNITS MATRIX)", "Available Units Matrix (Interactive)")}</span>
              <span
                style={{
                  fontSize: "0.65rem",
                  background: "#be123c",
                  color: "#ffffff",
                  padding: "1px 6px",
                  borderRadius: "10px",
                  fontWeight: "700",
                }}
              >
                {tx("المنظومة المعتمدة", "Accredited System")}
              </span>
            </div>
            <div style={{ fontSize: "0.68rem", color: "#94a3b8", marginTop: "1px" }}>
              {tx("تقاطع المشتقات مع الفصائل الـ 8 — اضغط على أي خانة لتصفية الأكياس بالأسفل", "Cross-grid of 8 ABO/Rh groups and derivatives — click any cell to filter")}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          <button
            type="button"
            onClick={handlePrintMatrix}
            style={{
              background: "#ffffff",
              color: "#0f172a",
              border: "none",
              padding: "3px 10px",
              borderRadius: "5px",
              fontWeight: "700",
              fontSize: "0.72rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <span>🖨️</span>
            <span>{tx("طباعة البيان", "Print Report")}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            style={{
              background: "rgba(255, 255, 255, 0.15)",
              color: "#ffffff",
              border: "none",
              padding: "3px 8px",
              borderRadius: "5px",
              fontSize: "0.72rem",
              fontWeight: "700",
              cursor: "pointer",
            }}
          >
            {isExpanded ? tx("▲ طي", "▲ Collapse") : tx("▼ إظهار", "▼ Expand")}
          </button>

          {/* زر عرض الكل لإلغاء التصفية */}
          {showUnitsTable && (
            <button
              type="button"
              onClick={handleShowAll}
              style={{
                background: "#e2e8f0",
                color: "#334155",
                border: "1px solid #cbd5e1",
                padding: "3px 8px",
                borderRadius: "5px",
                fontSize: "0.72rem",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              🗑️ {tx("عرض الكل", "Show All")}
            </button>
          )}
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.73rem", textAlign: "center" }}>
          <thead>
            <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0", color: "#334155" }}>
              <th style={{ padding: "4px 8px", textAlign: "right", minWidth: "220px", fontWeight: "800" }}>
                {tx("نوع المشتق الطبي (BLOOD COMPONENT)", "Blood Component")}
              </th>
              {bloodGroups.map((bg) => (
                <th
                  key={bg}
                  style={{
                    padding: "4px 3px",
                    minWidth: "44px",
                    fontWeight: "900",
                    color: bg.includes("-") ? "#2563eb" : "#be123c",
                    background: bg.includes("-") ? "rgba(37, 99, 235, 0.03)" : "rgba(225, 29, 72, 0.03)",
                  }}
                >
                  {bg}
                </th>
              ))}
              <th style={{ padding: "4px 6px", minWidth: "55px", fontWeight: "900", background: "#f1f5f9", color: "#0f172a" }}>
                TOTAL
              </th>
            </tr>
          </thead>
          <tbody>
            {productRows.map((p, idx) => {
              const rTotal = matrixData.rowTotals[p.key] || 0;
              return (
                <tr
                  key={p.key}
                  style={{
                    borderBottom: "1px solid #f1f5f9",
                    background: idx % 2 === 0 ? "#ffffff" : "#fdfefe",
                    transition: "background 0.15s ease",
                  }}
                >
                  <td
                    style={{
                      padding: "3px 8px",
                      textAlign: "right",
                      fontWeight: "700",
                      color: "#1e293b",
                      fontSize: "0.72rem",
                      fontFamily: "monospace, sans-serif",
                    }}
                  >
                    {p.label}
                  </td>

                  {bloodGroups.map((bg) => {
                    const count = matrixData.grid[p.key]?.[bg] || 0;
                    return (
                      <td
                        key={bg}
                        onClick={() => count > 0 && handleSelectCell(p.label, bg)}
                        style={{
                          padding: "2px 2px",
                          cursor: count > 0 ? "pointer" : "default",
                          backgroundColor: count > 0 ? "rgba(16, 185, 129, 0.08)" : "transparent",
                          color: count > 0 ? "#047857" : "#cbd5e1",
                          fontWeight: count > 0 ? "800" : "400",
                          transition: "all 0.15s ease",
                        }}
                        title={count > 0 ? (isEn ? `Click to view ${count} bags of group ${bg}` : `اضغط لعرض ${count} كيس من فصيلة ${bg}`) : tx("لا يوجد رصيد", "No stock")}
                      >
                        {count > 0 ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "1px 5px",
                              borderRadius: "4px",
                              background: "#ecfdf5",
                              border: "1px solid #a7f3d0",
                              fontSize: "0.72rem",
                            }}
                          >
                            {count}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  })}

                  <td
                    style={{
                      padding: "3px 6px",
                      fontWeight: "900",
                      background: "#f8fafc",
                      fontSize: "0.73rem",
                      color: rTotal > 0 ? "#0f172a" : "#94a3b8",
                    }}
                  >
                    {rTotal > 0 ? rTotal : "—"}
                  </td>
                </tr>
              );
            })}

            {/* Total Bottom Row */}
            <tr
              style={{
                background: "#fff1f2",
                borderTop: "1.5px solid #fecdd3",
                fontWeight: "900",
                fontSize: "0.74rem",
              }}
            >
              <td style={{ padding: "4px 8px", textAlign: "right", color: "#9f1239" }}>
                {tx("TOTAL AVAILABLE UNITS (إجمالي الرصيد المتاح)", "TOTAL AVAILABLE UNITS")}
              </td>
              {bloodGroups.map((bg) => {
                const cTotal = matrixData.colTotals[bg] || 0;
                return (
                  <td key={bg} style={{ padding: "4px 3px", color: bg.includes("-") ? "#1d4ed8" : "#be123c" }}>
                    {cTotal > 0 ? cTotal : "—"}
                  </td>
                );
              })}
              <td
                style={{
                  padding: "4px 6px",
                  background: "#be123c",
                  color: "#ffffff",
                  fontWeight: "900",
                }}
              >
                {matrixData.grandTotal}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );

  // Table below matrix section
  const unitsTableSection = showUnitsTable && selectedBloodGroup !== "ALL" ? (
    <div
      style={{
        background: "#ffffff",
        borderRadius: "12px",
        border: "1px solid #e2e8f0",
        padding: "12px 14px",
        boxShadow: "0 1px 6px rgba(0, 0, 0, 0.04)",
        marginTop: "8px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
            <span>{tx("أكياس الرصيد المتاح المعروضة", "Available Units Displayed")}</span>
            <span style={{ fontSize: "0.72rem", background: "#3b82f6", color: "white", padding: "1px 6px", borderRadius: "4px", fontWeight: "600" }}>
              {selectedBloodGroup}
            </span>
            {selectedComponentKey !== "ALL" && (
              <span style={{ fontSize: "0.68rem", background: "#f59e0b", color: "white", padding: "1px 4px", borderRadius: "4px", fontWeight: "600" }}>
                {getComponentName(selectedComponentKey)}
              </span>
            )}
          </h3>
          <small style={{ color: "#64748b", fontSize: "0.68rem" }}>
            {tx("الفصيلة: ", "Blood Group: ")}{selectedBloodGroup} {tx(" - المشتق: ", "Component: ")}{getComponentName(selectedComponentKey)}
          </small>
        </div>

        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleShowAll}
            style={{
              background: "#f87171",
              color: "#ffffff",
              border: "none",
              padding: "4px 10px",
              borderRadius: "6px",
              fontWeight: "700",
              fontSize: "0.72rem",
              cursor: "pointer",
            }}
          >
            {tx("إلغاء التصفية", "Clear Filter")}
          </button>
        </div>
      </div>

      {/* Table of filtered units */}
      {filteredUnitsForTable.length > 0 ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.71rem", textAlign: "right" }}>
            <thead
              style={{
                background: "#f8fafc",
                color: "#334155",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <tr>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "120px" }}>
                  {tx("رقم الكيس", "Bag Number")}
                </th>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "80px" }}>
                  {tx("فصيلة", "Blood Group")}
                </th>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "140px" }}>
                  {tx("المشتق", "Component")}
                </th>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "60px" }}>
                  {tx("الحجم", "Volume ml")}
                </th>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "100px" }}>
                  {tx("الحالة", "Status")}
                </th>
                <th style={{ padding: "4px 6px", fontWeight: "700", minWidth: "120px" }}>
                  {tx("الإجراءات", "Actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUnitsForTable.map((u) => {
                const filteredBg = (u.bloodGroup || "").toUpperCase();
                const filteredComp = (u.component || "").toLowerCase();
                const matchesComponent =
                  selectedComponentKey === "ALL" ||
                  filteredComp.includes(selectedComponentKey.toLowerCase()) ||
                  filteredComp.includes(getComponentName(selectedComponentKey).toLowerCase());

                // Show only if matches both blood group and (component all or selected)
                const showRow =
                  filteredBg === selectedBloodGroup.toUpperCase() && (selectedComponentKey === "ALL" || matchesComponent);

                if (!showRow) return null;

                const canIssue =
                  u.status === "AVAILABLE" || u.status === "RESERVED" || u.status === "COMPATIBLE";
                const canDispose =
                  u.status !== "DISCARDED" && u.status !== "ISSUED";

                return (
                  <tr
                    key={u.id}
                    style={{
                      borderBottom: "1px solid #f1f5f9",
                      background: u.status === "AVAILABLE" ? "#f0fdf4" : u.status === "RESERVED" ? "#eff6ff" : "#faf0f1",
                      transition: "background 0.15s ease",
                    }}
                  >
                    <td style={{ padding: "4px 6px", fontWeight: "600", color: "#0f172a" }}>
                      <span dir="ltr" style={{ unicodeBidi: "isolate" }}>#{u.bagNumber}</span>
                    </td>
                    <td style={{ padding: "4px 6px", color: "#475569" }}>{u.bloodGroup}</td>
                    <td style={{ padding: "4px 6px", color: "#475569" }}>{u.component}</td>
                    <td style={{ padding: "4px 6px", color: "#64748b" }}>{u.volumeMl} {tx("مل", "ml")}</td>
                    <td style={{ padding: "4px 6px", color: "#64748b" }}>{u.status}</td>
                    <td style={{ padding: "4px 6px" }}>
                      <div style={{ display: "flex", gap: "4px" }}>
                        {/* Issue Button */}
                        {canIssue && (
                          <button
                            type="button"
                            onClick={() => {
                              const unitToIssue = units.find((un) => String(un.id) === String(u.id));
                              if (unitToIssue && onOpenIssue) {
                                onOpenIssue(unitToIssue);
                              } else {
                                alert(tx("⚠️ يرجى تحديد كيس دم للصرف", "⚠️ Please select a blood unit for dispensing"));
                              }
                            }}
                            style={{
                              background: "#059669",
                              color: "#ffffff",
                              border: "none",
                              padding: "4px 8px",
                              borderRadius: "5px",
                              fontWeight: "700",
                              fontSize: "0.68rem",
                              cursor: "pointer",
                            }}
                          >
                            <span>💉</span>
                            <span>{tx("صرف", "Issue")}</span>
                          </button>
                        )}

                        {/* Print Barcode */}
                        {u.barcode && (
                          <button
                            type="button"
                            onClick={() => {
                              const barCodeData = u.barcode ? u.barcode.replace(/\*/g, "") : `${u.bagNumber}/2026`;
                              if (onPrintBarcode) {
                                onPrintBarcode({
                                  ...u,
                                  barcodeCode: barCodeData,
                                  component: u.component,
                                  bloodGroup: u.bloodGroup,
                                });
                              }
                            }}
                            style={{
                              background: "#3b82f6",
                              color: "#ffffff",
                              border: "none",
                              padding: "4px 8px",
                              borderRadius: "5px",
                              fontWeight: "700",
                              fontSize: "0.68rem",
                              cursor: "pointer",
                            }}
                          >
                            <span>🏷️</span>
                            <span>{tx("طباعة الباركود", "Print Barcode")}</span>
                          </button>
                        )}

                        {/* Dispose */}
                        {canDispose && (
                          <button
                            type="button"
                            onClick={() => {
                              const confirmed = confirm(
                                tx(
                                  `هل أنت متأكد من إعدام الكيس #${u.bagNumber}؟`,
                                  `Are you sure you want to discard bag #${u.bagNumber}?`
                                )
                              );
                              if (confirmed) {
                                const unitToDiscard = units.find((un) => String(un.id) === String(u.id));
                                if (unitToDiscard && onDiscard) {
                                  onDiscard(unitToDiscard.id, "تم إعدام الكيس من مصفوفة الرصيد المتاح", "ISSUE");
                                }
                              }
                            }}
                            style={{
                              background: "#dc2626",
                              color: "#ffffff",
                              border: "none",
                              padding: "4px 8px",
                              borderRadius: "5px",
                              fontWeight: "700",
                              fontSize: "0.68rem",
                              cursor: "pointer",
                            }}
                          >
                            <span>🗑️</span>
                            <span>{tx("إعدام", "Discard")}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: "16px", textAlign: "center", color: "#64748b" }}>
          {tx("لا توجد أكياس مطابقة للفصيلة والمشتق المحدد", "No units match the selected blood group and component")}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      {matrixSection}
      {unitsTableSection}
    </div>
  );
}