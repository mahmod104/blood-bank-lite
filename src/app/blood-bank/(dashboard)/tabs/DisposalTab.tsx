"use client";

import { useState, useMemo } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";
import DisposalPrintModal from "../components/DisposalPrintModal";

interface DisposalTabProps {
  units: any[];
  disposalLogs?: any[];
  onOpenDiscardModal: (unit: any) => void;
}

export default function DisposalTab({ units, disposalLogs = [], onOpenDiscardModal }: DisposalTabProps) {
  const { isEn, tx, formatComponent, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [activeSubTab, setActiveSubTab] = useState<"EXPIRED" | "DEPARTMENT_LOGS" | "DISCARDED">("EXPIRED");
  const [departmentFilter, setDepartmentFilter] = useState<string>("ALL");

  // فلاتر سجل الأكياس المتلفة والمسقطة
  const [discardGroupFilter, setDiscardGroupFilter] = useState<string>("ALL");
  const [discardReasonFilter, setDiscardReasonFilter] = useState<string>("ALL");
  const [discardDateFrom, setDiscardDateFrom] = useState<string>("");
  const [discardDateTo, setDiscardDateTo] = useState<string>("");
  const [discardSearch, setDiscardSearch] = useState<string>("");
  const [selectedDiscardIds, setSelectedDiscardIds] = useState<number[]>([]);

  // الطباعة الرسمية لمحاضر الإعدام
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printRecords, setPrintRecords] = useState<any[]>([]);
  const [printTitle, setPrintTitle] = useState<string>("");

  const now = new Date();
  // الأكياس المنتهية الصلاحية: متاحة أو محجوزة أو في الاختبارات — أي كيس منتهي يستحق الإتلاف
  const expiredUnits = units.filter(
    (u) =>
      ["AVAILABLE", "RESERVED", "PENDING_CROSSMATCH", "PENDING_SEROLOGY"].includes(u.status) &&
      u.expiryDate &&
      new Date(u.expiryDate) < now
  );

  const discardedUnits = useMemo(() => units.filter((u) => u.status === "DISCARDED"), [units]);

  const classifyDiscardReason = (notes?: string | null) => {
    const n = (notes || "").toLowerCase();
    if (n.includes("فيروس") || n.includes("positive") || n.includes("serology") || n.includes("hiv") || n.includes("hcv") || n.includes("hbsag") || n.includes("syphilis") || n.includes("إيجابي")) {
      return "VIRAL";
    }
    if (n.includes("صلاحية") || n.includes("منتهي") || n.includes("expir")) {
      return "EXPIRY";
    }
    return "OTHER";
  };

  const filteredDiscardedUnits = useMemo(() => {
    return discardedUnits.filter((u) => {
      if (discardGroupFilter !== "ALL" && (u.bloodGroup || "").toUpperCase() !== discardGroupFilter) {
        return false;
      }
      if (discardReasonFilter !== "ALL" && classifyDiscardReason(u.notes) !== discardReasonFilter) {
        return false;
      }
      const rawDate = u.updatedAt || u.createdAt;
      if ((discardDateFrom || discardDateTo) && rawDate) {
        const dStr = new Date(rawDate).toISOString().split("T")[0];
        if (discardDateFrom && dStr < discardDateFrom) return false;
        if (discardDateTo && dStr > discardDateTo) return false;
      }
      if (discardSearch.trim()) {
        const q = discardSearch.trim().toLowerCase();
        const bag = (u.bagNumber || "").toLowerCase();
        const notes = (u.notes || "").toLowerCase();
        const sup = (u.supplierName || "").toLowerCase();
        if (!bag.includes(q) && !notes.includes(q) && !sup.includes(q)) return false;
      }
      return true;
    });
  }, [discardedUnits, discardGroupFilter, discardReasonFilter, discardDateFrom, discardDateTo, discardSearch]);

  const filteredLogs = disposalLogs.filter((log) => {
    if (departmentFilter === "ALL") return true;
    return log.department === departmentFilter;
  });

  const handlePrintDepartmentLogs = () => {
    let logsToPrint = filteredLogs.length > 0 ? filteredLogs : disposalLogs;
    if (logsToPrint.length === 0) {
      logsToPrint = filteredDiscardedUnits.length > 0 ? filteredDiscardedUnits : expiredUnits;
    }
    setPrintRecords(logsToPrint);
    setPrintTitle(
      departmentFilter === "ALL"
        ? tx("محضر إعدام وإسقاط الدم ومشتقاته لجميع الأقسام", "Blood & Derivatives Disposal Protocol - All Depts")
        : tx(`محضر إعدام وإسقاط الدم ومشتقاته - قسم ${departmentFilter}`, `Disposal Protocol - ${departmentFilter} Dept`)
    );
    setPrintModalOpen(true);
  };

  const handlePrintDiscardedUnits = () => {
    const selected = selectedDiscardIds.length > 0
      ? filteredDiscardedUnits.filter((u) => selectedDiscardIds.includes(u.id))
      : filteredDiscardedUnits;
    const parts: string[] = [];
    if (discardGroupFilter !== "ALL") parts.push(tx(`فصيلة ${discardGroupFilter}`, `Group ${discardGroupFilter}`));
    if (discardReasonFilter === "VIRAL") parts.push(tx("إيجابي فيروسات", "Viral Positive"));
    else if (discardReasonFilter === "EXPIRY") parts.push(tx("منتهي الصلاحية", "Expired"));
    else if (discardReasonFilter === "OTHER") parts.push(tx("إعدام أقسام / أسباب أخرى", "Other / Dept Waste"));
    if (discardDateFrom || discardDateTo) parts.push(`${discardDateFrom || "..."} → ${discardDateTo || "..."}`);

    setPrintRecords(selected);
    setPrintTitle(
      parts.length > 0
        ? tx(`سجل ومحضر الأكياس المتلفة (${parts.join(" • ")})`, `Discarded Blood Bags Protocol (${parts.join(" • ")})`)
        : tx("سجل ومحضر الأكياس المتلفة والمسقطة طبياً", "Medically Discarded & Waste Blood Bags Registry")
    );
    setPrintModalOpen(true);
  };

  const handleMainPrint = () => {
    if (activeSubTab === "DISCARDED") {
      handlePrintDiscardedUnits();
    } else if (activeSubTab === "EXPIRED") {
      if (expiredUnits.length > 0) {
        setPrintRecords(expiredUnits);
        setPrintTitle(tx("محضر إعدام وإسقاط أكياس الدم منتهية الصلاحية", "Expired Blood Units Disposal Protocol"));
        setPrintModalOpen(true);
      } else {
        handlePrintDepartmentLogs();
      }
    } else {
      handlePrintDepartmentLogs();
    }
  };

  const handlePrintSingleRecord = (rec: any) => {
    setPrintRecords([rec]);
    setPrintTitle(tx(`محضر إعدام رسمي لكيس دم رقم #${rec.bagNumber}`, `Official Disposal Protocol for Blood Bag #${rec.bagNumber}`));
    setPrintModalOpen(true);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Banner */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          padding: "20px 24px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #e11d48 0%, #be123c 100%)",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.75rem",
              boxShadow: "0 6px 16px rgba(225, 29, 72, 0.25)",
            }}
          >
            🗑️
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("سجل الإتلاف والإسقاط الطبي والكهنة (Medical Disposal & Biohazard Waste)", "Medical Disposal & Biohazard Waste Registry (Disposal)")}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.88rem", fontWeight: "600" }}>
              {tx("بروتوكول التخلص الطبي الآمن للأكياس المنتهية أو المعيبة بيولوجياً وفق الأسباب الـ 18 المعتمدة", "Safe biohazard disposal protocol for expired or defective units across the 18 approved causes")}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleMainPrint}
            style={{
              background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
              color: "#ffffff",
              border: "none",
              padding: "12px 20px",
              borderRadius: "12px",
              fontWeight: "800",
              fontSize: "0.92rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 4px 12px rgba(15, 23, 42, 0.25)",
              transition: "all 0.2s ease",
            }}
          >
            <span style={{ fontSize: "1.2rem" }}>🖨️</span>
            <span>{tx("طباعة محضر وسجل الإعدام الطبي (A4)", "Print Official Disposal Protocol (A4)")}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenDiscardModal(null)}
            style={{
              background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)",
              color: "#ffffff",
              border: "none",
              padding: "12px 22px",
              borderRadius: "12px",
              fontWeight: "800",
              fontSize: "0.95rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 4px 12px rgba(220, 38, 38, 0.35)",
              transition: "all 0.2s ease",
            }}
          >
            <span style={{ fontSize: "1.2rem" }}>➕</span>
            <span>{tx("تسجيل محضر إعدام كيس دم جديد", "Record New Blood Disposal Report")}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (clickable to switch sub-tab table) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
        <button
          type="button"
          onClick={() => setActiveSubTab("EXPIRED")}
          style={{
            background: activeSubTab === "EXPIRED" ? "#fef2f2" : "#ffffff",
            borderRadius: "14px",
            padding: "18px 20px",
            border: activeSubTab === "EXPIRED" ? "2px solid #ef4444" : "1px solid #e2e8f0",
            borderRight: "4px solid #ef4444",
            cursor: "pointer",
            textAlign: isEn ? "left" : "right",
            outline: "none",
            boxShadow: activeSubTab === "EXPIRED" ? "0 0 0 3px rgba(239,68,68,0.14)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>
            {tx("أكياس منتهية تتطلب الإتلاف فوراً", "Expired Units Requiring Disposal")}
          </div>
          <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#dc2626", marginTop: "4px" }}>{expiredUnits.length}</div>
          <div style={{ fontSize: "0.75rem", color: "#ef4444", marginTop: "4px", fontWeight: "600" }}>
            {expiredUnits.length > 0 ? tx("⚠️ تتطلب اتخاذ قرار الإسقاط", "⚠️ Action Required") : tx("✓ لا توجد أكياس منتهية", "✓ No Expired Bags")}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("DISCARDED")}
          style={{
            background: activeSubTab === "DISCARDED" ? "#f1f5f9" : "#ffffff",
            borderRadius: "14px",
            padding: "18px 20px",
            border: activeSubTab === "DISCARDED" ? "2px solid #334155" : "1px solid #e2e8f0",
            borderRight: "4px solid #64748b",
            cursor: "pointer",
            textAlign: isEn ? "left" : "right",
            outline: "none",
            boxShadow: activeSubTab === "DISCARDED" ? "0 0 0 3px rgba(51,65,85,0.12)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>
            {tx("إجمالي الأكياس المتلفة والمسقطة", "Total Discarded Units")}
          </div>
          <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#334155", marginTop: "4px" }}>{discardedUnits.length}</div>
          <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", fontWeight: "600" }}>
            {tx("موثقة بمحاضر كهنة وإتلاف", "Documented in disposal reports")}
          </div>
        </button>

        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "18px 20px", border: "1px solid #e2e8f0", borderRight: "4px solid #10b981" }}>
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>
            {tx("نسبة سلامة المخزون الصالح", "Stock Safety Rate")}
          </div>
          <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#059669", marginTop: "4px" }}>
            {units.length > 0 ? Math.round(((units.length - expiredUnits.length - discardedUnits.length) / units.length) * 100) : 100}%
          </div>
          <div style={{ fontSize: "0.75rem", color: "#10b981", marginTop: "4px", fontWeight: "600" }}>
            {tx("أكياس صالحة ومطابقة", "Tested & Valid Units")}
          </div>
        </div>
      </div>

      {/* Sub tabs */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "10px", flexWrap: "wrap", gap: "10px" }}>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            onClick={() => setActiveSubTab("EXPIRED")}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: activeSubTab === "EXPIRED" ? "#ef4444" : "#f1f5f9",
              color: activeSubTab === "EXPIRED" ? "#ffffff" : "#475569",
              fontWeight: "700",
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            ⚠️ {tx("أكياس منتهية الصلاحية تتطلب الإتلاف", "Expired Bags Requiring Disposal")} ({expiredUnits.length})
          </button>

          <button
            onClick={() => setActiveSubTab("DEPARTMENT_LOGS")}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: activeSubTab === "DEPARTMENT_LOGS" ? "#7c3aed" : "#f1f5f9",
              color: activeSubTab === "DEPARTMENT_LOGS" ? "#ffffff" : "#475569",
              fontWeight: "700",
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            🏢 {tx("محاضر إعدام الأقسام (تبرع / مشتقات / صرف)", "Department Disposal Logs (Donation / Components / Issue)")} ({disposalLogs.length})
          </button>

          <button
            onClick={() => setActiveSubTab("DISCARDED")}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: activeSubTab === "DISCARDED" ? "#334155" : "#f1f5f9",
              color: activeSubTab === "DISCARDED" ? "#ffffff" : "#475569",
              fontWeight: "700",
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            📑 {tx("سجل ومحاضر الإتلاف السابقة", "Previous Disposal Records")} ({discardedUnits.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenDiscardModal(null)}
          style={{
            background: "#fee2e2",
            color: "#991b1b",
            border: "1px solid #fecaca",
            padding: "8px 16px",
            borderRadius: "8px",
            fontWeight: "800",
            fontSize: "0.85rem",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <span>➕</span>
          <span>{tx("إعدام كيس دم جديد", "New Disposal Report")}</span>
        </button>
      </div>

      {/* Table: Department Disposal Logs */}
      {activeSubTab === "DEPARTMENT_LOGS" && (
        <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "22px", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#6b21a8" }}>
                🏢 {tx("سجل إعدام الدم ومشتقاته حسب الأقسام (Department Disposal Log)", "Blood & Derivatives Department Disposal Log")}
              </h3>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.82rem" }}>
                {tx("توثيق نظام إعدام الأكياس وتصنيف أسباب الإعدام وفقاً للأقسام الطبية الثلاثة: التبرع، المشتقات، والصرف", "Official waste documentation categorized by three hospital departments: Donation, Components, and Issue")}
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handlePrintDepartmentLogs}
                style={{
                  background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                  color: "#ffffff",
                  border: "none",
                  padding: "6px 14px",
                  borderRadius: "8px",
                  fontWeight: "800",
                  fontSize: "0.80rem",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  boxShadow: "0 2px 6px rgba(15, 23, 42, 0.2)",
                }}
              >
                <span>🖨️</span>
                <span>{tx("طباعة محضر إعدام القسم", "Print Dept. Disposal Protocol")}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDiscardModal(null)}
                style={{
                  background: "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
                  color: "#ffffff",
                  border: "none",
                  padding: "6px 14px",
                  borderRadius: "8px",
                  fontWeight: "800",
                  fontSize: "0.80rem",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  boxShadow: "0 2px 6px rgba(124, 58, 237, 0.25)",
                }}
              >
                <span>➕</span>
                <span>{tx("تسجيل محضر إعدام كيس دم", "Record Blood Disposal")}</span>
              </button>

              {/* Department Filter */}
              <div style={{ display: "flex", gap: "5px" }}>
                <button
                  onClick={() => setDepartmentFilter("ALL")}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: "700",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    background: departmentFilter === "ALL" ? "#0f172a" : "#f1f5f9",
                    color: departmentFilter === "ALL" ? "#ffffff" : "#475569",
                  }}
                >
                  {tx("الكل", "All")} ({disposalLogs.length})
                </button>
                <button
                  onClick={() => setDepartmentFilter("DONATION")}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: "700",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    background: departmentFilter === "DONATION" ? "#c026d3" : "#f1f5f9",
                    color: departmentFilter === "DONATION" ? "#ffffff" : "#a21caf",
                  }}
                >
                  {tx("قسم التبرع", "Donation Dept.")}
                </button>
                <button
                  onClick={() => setDepartmentFilter("COMPONENTS")}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: "700",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    background: departmentFilter === "COMPONENTS" ? "#2563eb" : "#f1f5f9",
                    color: departmentFilter === "COMPONENTS" ? "#ffffff" : "#1d4ed8",
                  }}
                >
                  {tx("قسم المشتقات", "Components Dept.")}
                </button>
                <button
                  onClick={() => setDepartmentFilter("ISSUE")}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: "700",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    background: departmentFilter === "ISSUE" ? "#dc2626" : "#f1f5f9",
                    color: departmentFilter === "ISSUE" ? "#ffffff" : "#b91c1c",
                  }}
                >
                  {tx("قسم الصرف", "Issuance Dept.")}
                </button>
              </div>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569", fontSize: "0.86rem" }}>
                  <th style={{ padding: "12px 14px" }}>{tx("تاريخ التبرع", "Donation Date")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("رقم الكيس", "Bag #")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("رقم اللي", "Lot #")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("الفصيلة والمشتق", "Group & Component")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("تاريخ الصلاحية", "Expiry Date")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("القسم المسؤول", "Responsible Dept.")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("سبب الإعدام المعتمد", "Approved Disposal Reason")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("المسؤول", "Specialist")}</th>
                  <th style={{ padding: "12px 14px", textAlign: "center" }}>{tx("طباعة المحضر", "Print")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                      {tx("لا توجد محاضر إعدام مسجلة لهذا القسم حالياً", "No disposal reports registered for this department currently")}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log: any) => {
                    const deptLabel =
                      log.department === "DONATION"
                        ? { text: tx("قسم التبرع", "Donation Dept."), bg: "#fdf4ff", color: "#a21caf" }
                        : log.department === "COMPONENTS"
                          ? { text: tx("قسم المشتقات", "Components Dept."), bg: "#eff6ff", color: "#1d4ed8" }
                          : { text: tx("قسم الصرف", "Issuance Dept."), bg: "#fef2f2", color: "#b91c1c" };

                    return (
                      <tr key={log.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.88rem" }}>
                        <td style={{ padding: "12px 14px", color: "#64748b", fontSize: "0.82rem" }}>
                          {log.donationDate || log.collectionDate ? formatDate(log.donationDate || log.collectionDate) : "—"}
                        </td>
                        <td style={{ padding: "12px 14px", fontWeight: "800", color: "#0f172a" }}>
                          <span dir="ltr" style={{ unicodeBidi: "isolate" }}>#{log.bagNumber}</span>
                        </td>
                        <td style={{ padding: "12px 14px", fontFamily: "monospace", fontSize: "0.80rem", color: "#334155" }}>
                          {log.lotNumber || log.lineNo || "—"}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ fontWeight: "800", color: "#be123c", margin: "0 6px" }}>{log.bloodGroup || "—"}</span>
                          <span style={{ fontSize: "0.8rem", color: "#64748b" }}>({formatComponent(log.component)})</span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#dc2626", fontWeight: "700" }}>
                          {log.expiryDate ? formatDate(log.expiryDate) : "—"}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ background: deptLabel.bg, color: deptLabel.color, padding: "3px 10px", borderRadius: "8px", fontWeight: "800", fontSize: "0.78rem" }}>
                            {deptLabel.text}
                          </span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#dc2626", fontWeight: "700" }}>
                          {translateText(log.reason)}
                        </td>
                        <td style={{ padding: "12px 14px", color: "#334155", fontWeight: "600" }}>
                          {translateText(log.disposedBy || "أخصائي بنك الدم")}
                        </td>
                        <td style={{ padding: "12px 14px", textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => handlePrintSingleRecord(log)}
                            style={{
                              background: "#f1f5f9",
                              color: "#0f172a",
                              border: "1px solid #cbd5e1",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              fontWeight: "700",
                              fontSize: "0.76rem",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              transition: "all 0.15s ease",
                            }}
                            title={tx("طباعة محضر إعدام هذا الكيس", "Print disposal protocol for this bag")}
                          >
                            <span>🖨️</span>
                            <span>{tx("طباعة", "Print")}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Table: Expired units */}
      {activeSubTab === "EXPIRED" && (
        <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "22px", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "800", color: "#991b1b" }}>
                {tx("قائمة أكياس الدم منتهية الصلاحية (Expired Bags)", "Expired Blood Bags List (Expired Bags)")}
              </h3>
              <span style={{ fontSize: "0.82rem", color: "#64748b" }}>
                {tx("يمنع صرف هذه الأكياس لأي مريض ويجب إتلافها فوراً", "Dispensing these bags to any patient is prohibited; must be discarded immediately")}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenDiscardModal(null)}
              style={{
                background: "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)",
                color: "#ffffff",
                border: "none",
                padding: "8px 16px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 2px 6px rgba(220, 38, 38, 0.25)",
              }}
            >
              <span>➕</span>
              <span>{tx("تسجيل محضر إعدام كيس دم", "Record Blood Disposal")}</span>
            </button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569", fontSize: "0.86rem" }}>
                  <th style={{ padding: "12px 14px" }}>{tx("رقم الكيس", "Bag #")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("الباركود والفصيلة", "Barcode & Group")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("المشتق", "Component")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("تاريخ الانتهاء", "Expiry Date")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("مدة الانتهاء", "Expired Since")}</th>
                  <th style={{ padding: "12px 14px" }}>{tx("مكان الحفظ الحالي", "Storage Location")}</th>
                  <th style={{ padding: "12px 14px", textAlign: "center" }}>{tx("إجراء الإسقاط والإتلاف", "Disposal Action")}</th>
                </tr>
              </thead>
              <tbody>
                {expiredUnits.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: "30px 20px", textAlign: "center" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                        <span style={{ color: "#059669", fontWeight: "700", fontSize: "1rem" }}>
                          🎉 {tx("ممتاز! لا توجد أي أكياس دم منتهية الصلاحية في بنك الدم حالياً", "Excellent! No expired blood units in the blood bank currently")}
                        </span>
                        <span style={{ color: "#64748b", fontSize: "0.85rem" }}>
                          {tx("إذا كنت تريد إعدام كيس لأسباب أخرى (كسر، فحص فيروسات إيجابي، عينات غير مطابقة، عدم اكتمال السحب، إلخ):", "To discard a bag for other reasons (breakage, reactive serology, incompatible sample, incomplete collection):")}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenDiscardModal(null)}
                          style={{
                            background: "linear-gradient(135deg, #e11d48 0%, #be123c 100%)",
                            color: "#ffffff",
                            border: "none",
                            padding: "9px 20px",
                            borderRadius: "10px",
                            fontWeight: "800",
                            fontSize: "0.9rem",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            boxShadow: "0 3px 10px rgba(225, 29, 72, 0.3)",
                          }}
                        >
                          <span>➕</span>
                          <span>{tx("تسجيل محضر إعدام كيس دم جديد الآن", "Record New Blood Disposal Report Now")}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  expiredUnits.map((u) => {
                    const daysExpired = Math.floor((new Date().getTime() - new Date(u.expiryDate).getTime()) / (1000 * 60 * 60 * 24));

                    return (
                      <tr key={u.id} style={{ borderBottom: "1px solid #fecaca", backgroundColor: "#fff5f5", fontSize: "0.88rem" }}>
                        <td style={{ padding: "12px 14px", fontWeight: "900", color: "#991b1b" }}>
                          #{u.bagNumber}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ fontWeight: "900", color: "#be123c", margin: "0 6px" }}>{u.bloodGroup}</span>
                          <span style={{ fontFamily: "monospace", fontSize: "0.78rem", color: "#64748b" }}>({u.barcode})</span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#475569" }}>
                          {formatComponent(u.component)}
                        </td>
                        <td style={{ padding: "12px 14px", color: "#dc2626", fontWeight: "800" }}>
                          {formatDate(u.expiryDate)}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span style={{ background: "#fee2e2", color: "#991b1b", padding: "2px 8px", borderRadius: "6px", fontSize: "0.78rem", fontWeight: "800" }}>
                            {tx(`منتهٍ منذ ${daysExpired} يوم`, `Expired ${daysExpired} days ago`)}
                          </span>
                        </td>
                        <td style={{ padding: "12px 14px", color: "#64748b", fontSize: "0.82rem" }}>
                          {translateText(u.storageLocation || "الثلاجة")}
                        </td>
                        <td style={{ padding: "12px 14px", textAlign: "center" }}>
                          <button
                            onClick={() => onOpenDiscardModal(u)}
                            style={{
                              background: "#dc2626",
                              color: "#ffffff",
                              border: "none",
                              padding: "6px 14px",
                              borderRadius: "8px",
                              fontWeight: "700",
                              fontSize: "0.82rem",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              boxShadow: "0 2px 8px rgba(220, 38, 38, 0.3)",
                            }}
                          >
                            <span>🗑️</span>
                            <span>{tx("إتلاف طبي فوري", "Instant Medical Disposal")}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Table: Discarded units */}
      {activeSubTab === "DISCARDED" && (
        <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e2e8f0", padding: "14px 16px", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "800", color: "#0f172a" }}>
                {tx("محاضر وسجل الأكياس المتلفة والمسقطة طبياً", "Registry of Medically Discarded & Waste Blood Bags")}
              </h3>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.82rem" }}>
                {tx("سجل تاريخي شامل لكافة الأكياس التي تم إعدامها وإسقاطها من العهدة الطبية", "Comprehensive archive of all medically condemned and discarded units")}
              </p>
            </div>

            <button
              type="button"
              onClick={handlePrintDiscardedUnits}
              disabled={filteredDiscardedUnits.length === 0}
              style={{
                background: filteredDiscardedUnits.length === 0 ? "#cbd5e1" : "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                color: "#ffffff",
                border: "none",
                padding: "8px 16px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.84rem",
                cursor: filteredDiscardedUnits.length === 0 ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 2px 6px rgba(15, 23, 42, 0.2)",
              }}
            >
              <span>🖨️</span>
              <span>
                {selectedDiscardIds.length > 0
                  ? tx(`طباعة المحدد فقط (${selectedDiscardIds.length}) (A4)`, `Print Selected (${selectedDiscardIds.length}) (A4)`)
                  : tx(`طباعة السجل المفلتر (${filteredDiscardedUnits.length}) (A4)`, `Print Filtered Log (${filteredDiscardedUnits.length}) (A4)`)}
              </span>
            </button>
          </div>

          {/* شريط فلاتر سجل الأكياس المتلفة (الفصيلة، السبب، التاريخ، البحث) */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px", background: "#f8fafc", padding: "12px", borderRadius: "12px", border: "1px solid #e2e8f0", marginBottom: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.73rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                🩸 {tx("الفصيلة", "Blood Group")}
              </label>
              <select
                value={discardGroupFilter}
                onChange={(e) => setDiscardGroupFilter(e.target.value)}
                style={{ width: "100%", padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "700", background: "#ffffff" }}
              >
                <option value="ALL">{tx("كل الفصائل", "All Groups")}</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.73rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                ⚠️ {tx("سبب الإتلاف", "Disposal Reason")}
              </label>
              <select
                value={discardReasonFilter}
                onChange={(e) => setDiscardReasonFilter(e.target.value)}
                style={{ width: "100%", padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "700", background: "#ffffff" }}
              >
                <option value="ALL">{tx("كل الأسباب", "All Reasons")}</option>
                <option value="VIRAL">{tx("إيجابية فيروسات (Serology +ve)", "Viral Positive")}</option>
                <option value="EXPIRY">{tx("انتهاء الصلاحية", "Expired")}</option>
                <option value="OTHER">{tx("إعدام أقسام / تلف / أخرى", "Dept Waste / Damaged / Other")}</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.73rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                📅 {tx("من تاريخ", "From Date")}
              </label>
              <input
                type="date"
                value={discardDateFrom}
                onChange={(e) => setDiscardDateFrom(e.target.value)}
                style={{ width: "100%", padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", background: "#ffffff" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.73rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                📅 {tx("إلى تاريخ", "To Date")}
              </label>
              <input
                type="date"
                value={discardDateTo}
                onChange={(e) => setDiscardDateTo(e.target.value)}
                style={{ width: "100%", padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", background: "#ffffff" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.73rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                🔍 {tx("بحث برقم الكيس / التفاصيل", "Search Bag / Details")}
              </label>
              <input
                type="text"
                value={discardSearch}
                onChange={(e) => setDiscardSearch(e.target.value)}
                placeholder={tx("رقم الكيس أو السبب...", "Bag # or reason...")}
                style={{ width: "100%", padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", background: "#ffffff" }}
              />
            </div>

            {(discardGroupFilter !== "ALL" || discardReasonFilter !== "ALL" || discardDateFrom || discardDateTo || discardSearch || selectedDiscardIds.length > 0) && (
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => {
                    setDiscardGroupFilter("ALL");
                    setDiscardReasonFilter("ALL");
                    setDiscardDateFrom("");
                    setDiscardDateTo("");
                    setDiscardSearch("");
                    setSelectedDiscardIds([]);
                  }}
                  style={{ width: "100%", padding: "6px 10px", borderRadius: "8px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "0.78rem", fontWeight: "800", cursor: "pointer" }}
                >
                  ↺ {tx("مسح الفلاتر", "Reset Filters")}
                </button>
              </div>
            )}
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", minWidth: 0, borderCollapse: "collapse", fontSize: "0.74rem", tableLayout: "auto" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569", fontSize: "0.72rem" }}>
                  <th style={{ padding: "6px 4px", textAlign: "center", width: "32px" }}>
                    <input
                      type="checkbox"
                      checked={filteredDiscardedUnits.length > 0 && filteredDiscardedUnits.every((u) => selectedDiscardIds.includes(u.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedDiscardIds(filteredDiscardedUnits.map((u) => u.id));
                        } else {
                          setSelectedDiscardIds([]);
                        }
                      }}
                      title={tx("تحديد كل المعروض للطباعة", "Select all filtered for print")}
                      style={{ width: "14px", height: "14px", accentColor: "#0f172a", cursor: "pointer" }}
                    />
                  </th>
                  <th style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>{tx("رقم الكيس", "Bag #")}</th>
                  <th style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>{tx("الفصيلة والمشتق", "Group & Comp.")}</th>
                  <th style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>{tx("التاريخ", "Date")}</th>
                  <th style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>{tx("الجهة المصدرة", "Source")}</th>
                  <th style={{ padding: "6px 6px" }}>{tx("سبب الإتلاف والتفاصيل", "Reason & Details")}</th>
                  <th style={{ padding: "6px 6px", textAlign: "center", whiteSpace: "nowrap" }}>{tx("الحالة", "Status")}</th>
                  <th style={{ padding: "6px 6px", textAlign: "center", whiteSpace: "nowrap" }}>{tx("طباعة", "Print")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDiscardedUnits.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: "30px", textAlign: "center", color: "#64748b", fontSize: "0.82rem" }}>
                      {tx("لا توجد أكياس متلفة مطابقة للفلاتر المحددة", "No discarded bags match the selected filters")}
                    </td>
                  </tr>
                ) : (
                  filteredDiscardedUnits.map((u) => {
                    const isChecked = selectedDiscardIds.includes(u.id);
                    const dispDate = u.updatedAt || u.createdAt;
                    return (
                    <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.74rem", background: isChecked ? "#fffbeb" : "transparent" }}>
                      <td style={{ padding: "6px 4px", textAlign: "center", verticalAlign: "middle" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedDiscardIds((prev) => [...prev, u.id]);
                            } else {
                              setSelectedDiscardIds((prev) => prev.filter((id) => id !== u.id));
                            }
                          }}
                          style={{ width: "14px", height: "14px", accentColor: "#0f172a", cursor: "pointer" }}
                        />
                      </td>
                      <td style={{ padding: "6px 6px", fontWeight: "800", color: "#0f172a", whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        <span dir="ltr" style={{ unicodeBidi: "isolate" }}>#{u.bagNumber}</span>
                      </td>
                      <td style={{ padding: "6px 6px", whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        <span style={{ fontWeight: "800", color: "#be123c", marginLeft: "4px" }}>{u.bloodGroup}</span>
                        <span style={{ fontSize: "0.70rem", color: "#64748b" }}>({formatComponent(u.component)})</span>
                      </td>
                      <td style={{ padding: "6px 6px", color: "#475569", fontSize: "0.71rem", whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {dispDate ? formatDate(dispDate) : "—"}
                      </td>
                      <td style={{ padding: "6px 6px", color: "#475569", fontSize: "0.72rem", whiteSpace: "normal", verticalAlign: "middle" }}>
                        <div style={{ whiteSpace: "normal", overflowWrap: "anywhere", wordBreak: "break-word", maxWidth: "150px", lineHeight: 1.35 }}>
                          {translateText(u.supplierName || "توريد داخلي")}
                        </div>
                      </td>
                      <td style={{ padding: "6px 6px", color: "#dc2626", fontWeight: "600", fontSize: "0.71rem", whiteSpace: "normal", verticalAlign: "middle" }}>
                        <div style={{ whiteSpace: "normal", overflowWrap: "anywhere", wordBreak: "break-word", maxWidth: "250px", lineHeight: 1.35 }}>
                          {translateText(u.notes || "إتلاف طبي لانتهاء الصلاحية")}
                        </div>
                      </td>
                      <td style={{ padding: "6px 4px", textAlign: "center", whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        <span style={{ background: "#fee2e2", color: "#991b1b", padding: "2px 6px", borderRadius: "6px", fontSize: "0.68rem", fontWeight: "800", display: "inline-block", whiteSpace: "nowrap" }}>
                          ✕ {tx("تم الإتلاف", "Discarded")}
                        </span>
                      </td>
                      <td style={{ padding: "6px 4px", textAlign: "center", whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        <button
                          type="button"
                          onClick={() => handlePrintSingleRecord(u)}
                          style={{
                            background: "#f1f5f9",
                            color: "#0f172a",
                            border: "1px solid #cbd5e1",
                            padding: "3px 7px",
                            borderRadius: "6px",
                            fontWeight: "700",
                            fontSize: "0.70rem",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                            whiteSpace: "nowrap",
                          }}
                          title={tx("طباعة محضر إعدام هذا الكيس", "Print disposal protocol for this bag")}
                        >
                          <span>🖨️</span>
                          <span>{tx("طباعة", "Print")}</span>
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Disposal Protocol Printable Modal */}
      {printModalOpen && (
        <DisposalPrintModal
          records={printRecords}
          title={printTitle}
          departmentFilter={departmentFilter}
          onClose={() => setPrintModalOpen(false)}
        />
      )}
    </div>
  );
}
