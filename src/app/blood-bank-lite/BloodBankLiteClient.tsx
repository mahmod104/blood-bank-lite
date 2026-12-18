"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { logoutAction } from "@/actions/authActions";
import {
  getBloodBankLiteBundle,
  createBloodUnit,
  createBloodDonor,
  issueBloodUnit,
  discardBloodUnit,
  saveCrossMatchTest,
} from "@/actions/bloodBankActions";
import { useBloodBankLanguage } from "../blood-bank/context/BloodBankLanguageContext";
import AvailableUnitsMatrix from "../blood-bank/(dashboard)/components/AvailableUnitsMatrix";
import type { BarcodeLabelData } from "../blood-bank/(dashboard)/components/BloodBarcodeModal";
import { printBatchThermalBarcodes50x25, printBatchISBTLabels } from "@/lib/batchBarcodePrint";
import { getPreferredEmployeeName } from "@/lib/auditHelpers";

const RegistrationTab = dynamic(() => import("../blood-bank/(dashboard)/tabs/RegistrationTab"), { ssr: false });
const CompatibilityTab = dynamic(() => import("../blood-bank/(dashboard)/tabs/CompatibilityTab"), { ssr: false });
const DonorPhlebotomyModal = dynamic(() => import("../blood-bank/(dashboard)/components/DonorPhlebotomyModal"), { ssr: false });
const ComponentProcessingModal = dynamic(() => import("../blood-bank/(dashboard)/components/ComponentProcessingModal"), { ssr: false });
const BatchReleaseModal = dynamic(() => import("../blood-bank/(dashboard)/components/BatchReleaseModal"), { ssr: false });
const BloodBarcodeModal = dynamic(() => import("../blood-bank/(dashboard)/components/BloodBarcodeModal"), { ssr: false });
const ISBTBagLabelModal = dynamic(() => import("../blood-bank/(dashboard)/components/ISBTBagLabelModal"), { ssr: false });
const BloodSalesInvoiceModal = dynamic(() => import("../blood-bank/(dashboard)/components/BloodSalesInvoiceModal"), { ssr: false });
const DiscardModal = dynamic(() => import("../blood-bank/(dashboard)/components/DiscardModal"), { ssr: false });
const BackupTab = dynamic(() => import("../blood-bank/(dashboard)/tabs/BackupTab"), { ssr: false });
const DisposalTab = dynamic(() => import("../blood-bank/(dashboard)/tabs/DisposalTab"), { ssr: false });
const HospitalShippingTab = dynamic(() => import("../blood-bank/(dashboard)/tabs/HospitalShippingTab"), { ssr: false });
const DeveloperContactModal = dynamic(() => import("../blood-bank/(dashboard)/components/DeveloperContactModal"), { ssr: false });

interface BloodBankLiteClientProps {
  initialSession: any;
  initialMetrics: any;
  initialUnits: any[];
  initialIssuances: any[];
  initialDonors: any[];
  initialCases: any[];
  initialDisposalLogs: any[];
}

type LiteTab = "dashboard" | "reception" | "lab" | "issuing" | "shipping" | "disposal" | "backup";

export default function BloodBankLiteClient({
  initialSession,
  initialMetrics,
  initialUnits,
  initialIssuances,
  initialDonors,
  initialCases,
  initialDisposalLogs,
}: BloodBankLiteClientProps) {
  const { isEn, tx, formatComponent, formatStatus, formatDate, toggleLanguage } = useBloodBankLanguage();

  const [activeTab, setActiveTab] = useState<LiteTab>("dashboard");
  const [receptionSubTab, setReceptionSubTab] = useState<"cases" | "donors">("cases");
  const [labSubTab, setLabSubTab] = useState<"processing" | "compatibility">("processing");

  const [units, setUnits] = useState<any[]>(initialUnits || []);
  const [issuances, setIssuances] = useState<any[]>(initialIssuances || []);
  const [donors, setDonors] = useState<any[]>(initialDonors || []);
  const [patientCases, setPatientCases] = useState<any[]>(initialCases || []);
  const [disposalLogs, setDisposalLogs] = useState<any[]>(initialDisposalLogs || []);
  const [metrics, setMetrics] = useState<any>(initialMetrics || {});

  const [loading, setLoading] = useState(false);
  const [showDevModal, setShowDevModal] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Selected context states
  const [selectedCaseForAction, setSelectedCaseForAction] = useState<any | null>(null);
  const [selectedDonorForDraw, setSelectedDonorForDraw] = useState<any | null>(null);
  const [selectedUnitForProcess, setSelectedUnitForProcess] = useState<any | null>(null);
  const [showBatchReleaseModal, setShowBatchReleaseModal] = useState(false);
  const [showAddDonorModal, setShowAddDonorModal] = useState(false);
  const [showInflowModal, setShowInflowModal] = useState(false);

  // Barcode & Invoice & Discard Modals
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [barcodeLabelData, setBarcodeLabelData] = useState<BarcodeLabelData | null>(null);
  const [showIsbtModal, setShowIsbtModal] = useState(false);
  const [selectedUnitForIsbt, setSelectedUnitForIsbt] = useState<any>(null);
  const [showSalesInvoiceModal, setShowSalesInvoiceModal] = useState(false);
  const [selectedIssuanceForInvoice, setSelectedIssuanceForInvoice] = useState<any>(null);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [selectedUnitForDiscard, setSelectedUnitForDiscard] = useState<any>(null);

  // Issue Modal State
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [selectedUnitForIssue, setSelectedUnitForIssue] = useState<any>(null);
  const [selectedCaseForIssue, setSelectedCaseForIssue] = useState<any>(null);
  const [issueMode, setIssueMode] = useState<"INTERNAL" | "GOV_HOSPITAL" | "PRIVATE_HOSPITAL">("INTERNAL");
  const [issueScanInput, setIssueScanInput] = useState("");
  const [issueScanStatus, setIssueScanStatus] = useState("");
  const [caseScanInput, setCaseScanInput] = useState("");
  const [issuingFilterPayment, setIssuingFilterPayment] = useState<string>("ALL");
  const [stockFilterGroup, setStockFilterGroup] = useState<string>("ALL");
  const [stockFilterComp, setStockFilterComp] = useState<string>("ALL");
  const [issueForm, setIssueForm] = useState({
    unitId: 0,
    patientName: "",
    medicalRecordNo: "",
    patientBloodGroup: "",
    hospitalLocation: "القسم الداخلي",
    doctorName: "د. الطبيب المعالج",
    financialAction: "CASH",
    price: 650,
    crossMatchResult: "COMPATIBLE",
    issuedBy: getPreferredEmployeeName(initialSession?.name, ""),
    receiverName: "تمريض القسم",
    notes: "",
  });

  // Add Donor Form
  const [donorForm, setDonorForm] = useState({
    name: "",
    nationalId: "",
    phone: "",
    age: "",
    bloodGroup: "لم تحدد (Undetected)",
    medicalNotes: "",
  });

  // External Inflow Form
  const [inflowForm, setInflowForm] = useState({
    bagNumber: "",
    lineNo: "",
    bloodGroup: "O+",
    component: "Packed Rbcs sagM",
    supplierName: "المصل واللقاح",
    chemistName: getPreferredEmployeeName(initialSession?.name, ""),
    donationDate: new Date().toISOString().split("T")[0],
    expiryDate: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    purchasePrice: 0,
  });

  const refreshAll = async () => {
    const res = await getBloodBankLiteBundle();
    if (res.success && res.data) {
      setUnits(res.data.units);
      setIssuances(res.data.issuances);
      setDonors(res.data.donors);
      setPatientCases(res.data.cases);
      setDisposalLogs(res.data.disposalLogs);
      setMetrics(res.data.metrics);
    }
  };

  // Smart Component-Specific Expiry Alerts (7d RBC, 30d Plasma, 1d Platelets)
  const expiryAlerts = useMemo(() => {
    const now = Date.now();
    return units
      .filter((u) => u.status === "AVAILABLE" || u.status === "RESERVED" || u.status === "PENDING_SEROLOGY")
      .map((u) => {
        const expMs = u.expiryDate ? new Date(u.expiryDate).getTime() : 0;
        if (!expMs) return null;
        const daysLeft = Math.ceil((expMs - now) / (1000 * 60 * 60 * 24));
        const comp = (u.component || "").toLowerCase();
        const isPlasma = comp.includes("ffp") || comp === "fp" || comp.includes("plasma") || comp.includes("cryo") || comp.includes("csp");
        const isPlatelet = comp.includes("plt") || comp.includes("platelet");
        const thresholdDays = isPlatelet ? 1 : isPlasma ? 120 : 7;
        if (daysLeft <= thresholdDays) {
          return { unit: u, daysLeft, thresholdDays, isExpired: daysLeft <= 0 };
        }
        return null;
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.daysLeft - b.daysLeft) as {
        unit: any;
        daysLeft: number;
        thresholdDays: number;
        isExpired: boolean;
      }[];
  }, [units]);

  // Pending lab/processing units (drawn or awaiting serology/components)
  const pendingLabUnits = useMemo(
    () => units.filter((u) => u.status === "PENDING_SEROLOGY" || u.status === "QUARANTINED"),
    [units]
  );

  // Issuable stock units
  const issuableUnits = useMemo(
    () => units.filter((u) => u.status === "AVAILABLE" || u.status === "RESERVED" || u.status === "COMPATIBLE"),
    [units]
  );

  // Financial & Issuing breakdown stats
  const issuingFinanceStats = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    issuances.forEach((iss) => {
      const k = iss.financialAction || "CASH";
      if (!map[k]) map[k] = { count: 0, total: 0 };
      map[k].count += 1;
      map[k].total += Number(iss.price || 0);
    });
    return map;
  }, [issuances]);

  const handleOpenIssueModal = (
    unit: any,
    mode: "INTERNAL" | "GOV_HOSPITAL" | "PRIVATE_HOSPITAL" = "INTERNAL",
    patientCase?: any
  ) => {
    let targetUnit = unit;
    if (!targetUnit && patientCase) {
      targetUnit = issuableUnits.find(
        (u) =>
          u.status === "AVAILABLE" &&
          (!patientCase.bloodGroup || patientCase.bloodGroup === "PENDING" || u.bloodGroup === patientCase.bloodGroup)
      );
      if (!targetUnit) {
        alert(tx("لا توجد أكياس متاحة مطابقة لفصيلة الحالة حالياً.", "No matching available bags in stock."));
        return;
      }
    }
    if (!targetUnit) {
      targetUnit = issuableUnits[0];
    }
    if (!targetUnit) {
      alert(tx("لا توجد أكياس جاهزة للصرف في المخزون.", "No issuable blood bags in stock."));
      return;
    }

    let linkedCase = patientCase;
    if (!linkedCase && (targetUnit.status === "RESERVED" || targetUnit.status === "COMPATIBLE")) {
      linkedCase =
        patientCases.find((c) =>
          (c.assignedBags || "").split(",").map((b: string) => b.trim()).includes(targetUnit.bagNumber)
        ) || null;
    }

    const effectiveMode = linkedCase ? "INTERNAL" : mode;
    setSelectedUnitForIssue(targetUnit);
    setSelectedCaseForIssue(linkedCase || null);
    setIssueMode(effectiveMode);
    setIssueScanInput("");
    setIssueScanStatus("");
    setCaseScanInput("");

    const defaultPrice = effectiveMode === "GOV_HOSPITAL" ? 350 : effectiveMode === "PRIVATE_HOSPITAL" ? 750 : 650;
    setIssueForm({
      unitId: targetUnit.id,
      patientName: linkedCase?.patientName || (effectiveMode === "GOV_HOSPITAL" ? "مستشفى حكومي" : effectiveMode === "PRIVATE_HOSPITAL" ? "مستشفى خاص" : ""),
      medicalRecordNo: linkedCase?.medicalRecordNo || linkedCase?.nationalId || "",
      patientBloodGroup: linkedCase?.bloodGroup && linkedCase.bloodGroup !== "PENDING" ? linkedCase.bloodGroup : targetUnit.bloodGroup,
      hospitalLocation: linkedCase?.hospitalLocation || (effectiveMode === "INTERNAL" ? "القسم الداخلي" : "شحن خارجي"),
      doctorName: linkedCase?.doctorName || "د. الطبيب المعالج",
      financialAction: linkedCase?.financialAction || (effectiveMode === "INTERNAL" ? "CASH" : effectiveMode),
      price: defaultPrice,
      crossMatchResult: "COMPATIBLE",
      issuedBy: getPreferredEmployeeName(initialSession?.name, ""),
      receiverName: effectiveMode === "INTERNAL" ? "تمريض القسم" : "مندوب المستشفى",
      notes: linkedCase?.caseNumber ? `طلب حالة رقم: ${linkedCase.caseNumber}` : "",
    });
    setShowIssueModal(true);
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueForm.patientName.trim()) {
      alert(tx("يرجى إدخال اسم المريض أو الجهة المستلمة.", "Please enter patient or hospital name."));
      return;
    }
    setLoading(true);
    const res = await issueBloodUnit({
      ...issueForm,
      caseId: selectedCaseForIssue?.id,
    });
    setLoading(false);
    if (res.success) {
      if (selectedUnitForIssue) {
        printBatchThermalBarcodes50x25(
          [
            {
              ...selectedUnitForIssue,
              patientName: issueForm.patientName.trim(),
              medicalRecordNo: issueForm.medicalRecordNo.trim(),
            },
          ],
          { isEn }
        );
      }
      setShowIssueModal(false);
      setFeedback({ type: "success", msg: tx("✅ تم صرف الكيس وخصمه من المخزون وطباعة الباركود تلقائياً.", "✅ Unit dispensed, deducted from stock, and barcode printed.") });
      await refreshAll();
    } else {
      alert(res.error || tx("تعذر إتمام الصرف.", "Failed to complete dispense."));
    }
  };

  const handleAddDonorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donorForm.name.trim()) return;
    setLoading(true);
    const res = await createBloodDonor({
      name: donorForm.name,
      nationalId: donorForm.nationalId,
      phone: donorForm.phone,
      age: donorForm.age ? Number(donorForm.age) : undefined,
      bloodGroup: donorForm.bloodGroup,
      medicalNotes: donorForm.medicalNotes,
    });
    setLoading(false);
    if (res.success) {
      setShowAddDonorModal(false);
      setDonorForm({ name: "", nationalId: "", phone: "", age: "", bloodGroup: "لم تحدد (Undetected)", medicalNotes: "" });
      setFeedback({ type: "success", msg: tx("✅ تم تسجيل المتبرع بنجاح.", "✅ Donor registered successfully.") });
      await refreshAll();
    } else {
      alert(res.error || tx("تعذر تسجيل المتبرع.", "Failed to register donor."));
    }
  };

  const handleInflowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inflowForm.bagNumber.trim()) return;
    setLoading(true);
    const res = await createBloodUnit({
      ...inflowForm,
      sourceType: "OUTSOURCE",
      status: "AVAILABLE",
    });
    setLoading(false);
    if (res.success) {
      setShowInflowModal(false);
      setInflowForm({
        ...inflowForm,
        bagNumber: "",
        lineNo: "",
        purchasePrice: 0,
      });
      setFeedback({ type: "success", msg: tx("✅ تم تسجيل الوارد الخارجي وإضافته للمخزون فوراً.", "✅ External unit added directly to stock.") });
      await refreshAll();
    } else {
      alert(res.error || tx("تعذر تسجيل الوارد الخارجي.", "Failed to register external inflow."));
    }
  };

  const handleDiscardSubmit = async (
    reason: string,
    chemist: string,
    _department: "DONATION" | "COMPONENTS" | "ISSUE" = "ISSUE",
    targetUnitId?: number
  ) => {
    const id = targetUnitId || selectedUnitForDiscard?.id;
    if (!id) return;
    setLoading(true);
    const res = await discardBloodUnit(id, reason, chemist);
    setLoading(false);
    if (res.success) {
      setShowDiscardModal(false);
      setSelectedUnitForDiscard(null);
      setFeedback({ type: "success", msg: tx("🗑️ تم توثيق إعدام الكيس وخصمه من الرصيد.", "🗑️ Unit discarded and logged.") });
      await refreshAll();
    } else {
      alert(res.error || tx("تعذر إتمام الإعدام.", "Failed to discard unit."));
    }
  };

  const navTabs: { id: LiteTab; icon: string; label: string }[] = [
    { id: "dashboard", icon: "📊", label: tx("لوحة التحكم والرصيد الحي", "Dashboard & Live Stock") },
    { id: "reception", icon: "📋", label: tx("استقبال وشؤون المرضى", "Reception & Donors") },
    { id: "lab", icon: "🧪", label: tx("المعامل والمشتقات والإفراج", "Lab, Components & Release") },
    { id: "issuing", icon: "📤", label: tx("الصرف والتوريد والتوزيع", "Issuing, Inflow & Shipping") },
    { id: "shipping", icon: "🚚", label: tx("شحن وتوزيع المستشفيات", "Hospital Shipping") },
    { id: "disposal", icon: "🗑️", label: tx("الإعدام والإسقاط", "Disposal & Discard") },
    { id: "backup", icon: "💾", label: tx("النسخ الاحتياطي", "Backup & Restore") },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#f1f5f9", padding: "14px 18px", direction: isEn ? "ltr" : "rtl" }}>
      {/* Top Header */}
      <div
        style={{
          background: "linear-gradient(135deg, #0f766e 0%, #0d9488 100%)",
          borderRadius: "16px",
          padding: "14px 20px",
          color: "#ffffff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "14px",
          boxShadow: "0 6px 20px rgba(15, 118, 110, 0.22)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ fontSize: "1.8rem" }}>🩸</div>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "900", color: "#ffffff" }}>
              {tx("برنامج دم مصغر (Blood Bank Lite)", "Blood Bank Lite")}
            </h1>
            <p style={{ margin: 0, fontSize: "0.78rem", color: "#ccfbf1", fontWeight: "600" }}>
              {tx("نسخة مبسطة وسريعة: الرصيد الحي • الاستقبال والمتبرعين • المعامل والمشتقات • الصرف والتوزيع", "Streamlined Edition: Live Stock • Reception & Donors • Lab & Release • Issuing & Shipping")}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {initialSession?.name && (
            <span style={{ background: "rgba(255,255,255,0.14)", padding: "5px 10px", borderRadius: "8px", fontSize: "0.76rem", fontWeight: "700" }}>
              👤 {initialSession.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowDevModal(true)}
            style={{
              background: "rgba(16, 185, 129, 0.9)",
              border: "1px solid rgba(255,255,255,0.3)",
              color: "#ffffff",
              padding: "6px 12px",
              borderRadius: "8px",
              fontWeight: "800",
              fontSize: "0.78rem",
              cursor: "pointer",
            }}
          >
            👨‍💻 {tx("تواصل مع المطور", "Contact Dev")}
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            style={{
              background: "rgba(255,255,255,0.16)",
              border: "1px solid rgba(255,255,255,0.3)",
              color: "#ffffff",
              padding: "6px 12px",
              borderRadius: "8px",
              fontWeight: "800",
              fontSize: "0.78rem",
              cursor: "pointer",
            }}
          >
            🌐 {isEn ? "العربية" : "English"}
          </button>
          <button
            type="button"
            onClick={async () => {
              await logoutAction();
              window.location.href = "/blood-bank-lite/login";
            }}
            style={{
              background: "rgba(225, 29, 72, 0.9)",
              border: "none",
              color: "#ffffff",
              padding: "6px 12px",
              borderRadius: "8px",
              fontWeight: "800",
              fontSize: "0.78rem",
              cursor: "pointer",
            }}
          >
            🚪 {tx("خروج", "Logout")}
          </button>
        </div>
      </div>

      {/* 4 Main Navigation Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {navTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: "1 1 200px",
                padding: "11px 16px",
                borderRadius: "12px",
                border: active ? "2px solid #0f766e" : "1px solid #cbd5e1",
                background: active ? "#0f766e" : "#ffffff",
                color: active ? "#ffffff" : "#1e293b",
                fontWeight: "800",
                fontSize: "0.88rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                boxShadow: active ? "0 4px 12px rgba(15, 118, 110, 0.25)" : "none",
              }}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
              {tab.id === "lab" && pendingLabUnits.length > 0 && (
                <span style={{ background: active ? "#ffffff" : "#be123c", color: active ? "#0f766e" : "#ffffff", padding: "1px 7px", borderRadius: "999px", fontSize: "0.72rem", fontWeight: "900" }}>
                  {pendingLabUnits.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          style={{
            marginBottom: "12px",
            padding: "10px 14px",
            borderRadius: "10px",
            background: feedback.type === "success" ? "#ecfdf5" : "#fef2f2",
            border: `1px solid ${feedback.type === "success" ? "#86efac" : "#fecaca"}`,
            color: feedback.type === "success" ? "#065f46" : "#991b1b",
            fontWeight: "800",
            fontSize: "0.85rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{feedback.msg}</span>
          <button onClick={() => setFeedback(null)} style={{ background: "none", border: "none", cursor: "pointer", fontWeight: "900" }}>✕</button>
        </div>
      )}

      {/* ==================== TAB 1: DASHBOARD, LIVE STOCK & EXPIRY ALERTS ==================== */}
      {activeTab === "dashboard" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Clickable Dashboard KPI Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("lite-live-matrix");
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              style={{
                background: "#ffffff",
                borderRadius: "14px",
                padding: "14px 16px",
                border: "1px solid #e2e8f0",
                textAlign: "right",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: "0.76rem", color: "#64748b", fontWeight: "700" }}>{tx("الأكياس المتاحة بالثلاجات", "Available Stock")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#059669" }}>{metrics?.totalAvailable ?? issuableUnits.length}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setLabSubTab("processing");
                setActiveTab("lab");
              }}
              style={{
                background: "#ffffff",
                borderRadius: "14px",
                padding: "14px 16px",
                border: "1px solid #e2e8f0",
                textAlign: "right",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: "0.76rem", color: "#64748b", fontWeight: "700" }}>{tx("بانتظار المعمل والمشتقات", "Pending Lab & Release")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#d97706" }}>{pendingLabUnits.length}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("issuing")}
              style={{
                background: "#ffffff",
                borderRadius: "14px",
                padding: "14px 16px",
                border: "1px solid #e2e8f0",
                textAlign: "right",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: "0.76rem", color: "#64748b", fontWeight: "700" }}>{tx("الأكياس المنصرفة", "Dispensed Bags")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#2563eb" }}>{issuances.length}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setReceptionSubTab("cases");
                setActiveTab("reception");
              }}
              style={{
                background: "#ffffff",
                borderRadius: "14px",
                padding: "14px 16px",
                border: "1px solid #e2e8f0",
                textAlign: "right",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: "0.76rem", color: "#64748b", fontWeight: "700" }}>{tx("حالات بانتظار الصرف", "Pending Patient Cases")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: "900", color: "#be123c" }}>
                {patientCases.filter((c) => c.status !== "COMPLETED" && c.status !== "CANCELLED").length}
              </div>
            </button>
          </div>

          {/* Live Stock Matrix */}
          <div id="lite-live-matrix">
            <AvailableUnitsMatrix
              units={units}
              onSelectCell={(comp, bg) => {
                setStockFilterGroup(bg || "ALL");
                setStockFilterComp(comp && comp !== "ALL" ? comp : "ALL");
                setTimeout(() => {
                  const el = document.getElementById("lite-stock-table");
                  el?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 60);
              }}
            />
          </div>

          {/* Filtered Live Stock Units Table (scrolls here on Matrix cell click) */}
          <div id="lite-stock-table" style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: "900", color: "#0f172a" }}>
                  🩸 {tx("تفاصيل الأكياس المتاحة بالثلاجات (الرصيد الحي)", "Available Blood Units in Refrigerators")}
                </h3>
                {(stockFilterGroup !== "ALL" || stockFilterComp !== "ALL") && (
                  <div style={{ fontSize: "0.76rem", fontWeight: "800", color: "#be123c", marginTop: "3px" }}>
                    {tx("تصفية حسب:", "Filtered by:")} {stockFilterGroup !== "ALL" ? stockFilterGroup : ""} {stockFilterComp !== "ALL" ? `• ${stockFilterComp}` : ""}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                {["ALL", "O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setStockFilterGroup(g);
                      if (g === "ALL") setStockFilterComp("ALL");
                    }}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "8px",
                      border: stockFilterGroup === g ? "2px solid #0f766e" : "1px solid #cbd5e1",
                      background: stockFilterGroup === g ? "#ccfbf1" : "#ffffff",
                      color: stockFilterGroup === g ? "#0f766e" : "#334155",
                      fontWeight: "800",
                      fontSize: "0.75rem",
                      cursor: "pointer",
                    }}
                  >
                    {g === "ALL" ? tx("عرض الكل", "All") : g}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const filteredStock = issuableUnits.filter((u) => {
                if (stockFilterGroup !== "ALL" && u.bloodGroup !== stockFilterGroup) return false;
                if (stockFilterComp !== "ALL") {
                  const uc = (u.component || "").toLowerCase();
                  const fc = stockFilterComp.toLowerCase();
                  if (fc.includes("cpda") && !(uc.includes("cpda") || (uc.includes("rbc") && !uc.includes("sagm")))) return false;
                  if (fc.includes("sagm") && !uc.includes("sagm")) return false;
                  if (fc.includes("fresh frozen") && !uc.includes("ffp") && !uc.includes("fresh frozen")) return false;
                  if (fc.includes("frozen plasma (fp)") && !(uc === "fp" || (uc.includes("frozen") && !uc.includes("ffp") && !uc.includes("fresh")))) return false;
                  if (fc.includes("platelet") && !uc.includes("plt") && !uc.includes("platelet")) return false;
                  if (fc.includes("cryoprecipitate") && !uc.includes("cryo")) return false;
                  if (fc.includes("csp") && !uc.includes("csp")) return false;
                }
                return true;
              });

              if (filteredStock.length === 0) {
                return (
                  <div style={{ padding: "22px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px", fontSize: "0.84rem" }}>
                    {tx("لا توجد أكياس متاحة مطابقة لهذه الفصيلة / المشتق.", "No available units matching this blood group / component.")}
                  </div>
                );
              }

              return (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.82rem" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "8px 10px" }}>{tx("رقم الكيس", "Bag No.")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الفصيلة", "Group")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("المشتق", "Component")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("تاريخ الانتهاء", "Expiry")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("مكان الحفظ", "Storage")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الإجراءات", "Actions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStock.map((u) => (
                        <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "8px 10px", fontWeight: "900", color: "#0f172a" }} dir="ltr">#{u.bagNumber}</td>
                          <td style={{ padding: "8px 10px", fontWeight: "900", color: "#be123c" }} dir="ltr">{u.bloodGroup}</td>
                          <td style={{ padding: "8px 10px", fontWeight: "700" }}>{formatComponent(u.component)}</td>
                          <td style={{ padding: "8px 10px" }}>{formatDate(u.expiryDate)}</td>
                          <td style={{ padding: "8px 10px", color: "#475569" }}>{u.storageLocation || "—"}</td>
                          <td style={{ padding: "8px 10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              onClick={() => handleOpenIssueModal(u, "INTERNAL")}
                              style={{ background: "#059669", color: "#ffffff", border: "none", padding: "4px 10px", borderRadius: "6px", fontWeight: "800", fontSize: "0.74rem", cursor: "pointer" }}
                            >
                              📤 {tx("صرف", "Issue")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUnitForIsbt(u);
                                setShowIsbtModal(true);
                              }}
                              style={{ background: "#ffffff", border: "1px solid #cbd5e1", color: "#0f172a", padding: "4px 8px", borderRadius: "6px", fontWeight: "700", fontSize: "0.74rem", cursor: "pointer" }}
                            >
                              🏷️ {tx("باركود", "Barcode")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUnitForDiscard(u);
                                setShowDiscardModal(true);
                              }}
                              style={{ background: "#fee2e2", border: "1px solid #fecaca", color: "#b91c1c", padding: "4px 8px", borderRadius: "6px", fontWeight: "700", fontSize: "0.74rem", cursor: "pointer" }}
                            >
                              🗑️ {tx("إعدام", "Discard")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>

          {/* Smart Expiry & Safety Alerts (7d RBC, 30d Plasma, 1d Platelets) */}
          <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: "900", color: "#0f172a" }}>
                ⚠️ {tx("تنبيهات الصلاحية والأمان (دم 7 أيام • بلازما 120 يوماً • صفائح يوم واحد)", "Safety & Expiry Alerts (RBC 7d • Plasma 120d • Platelets 1d)")}
              </h3>
              <span style={{ fontSize: "0.76rem", fontWeight: "800", color: "#be123c" }}>
                {expiryAlerts.length} {tx("تنبيه", "alert(s)")}
              </span>
            </div>

            {expiryAlerts.length === 0 ? (
              <div style={{ padding: "18px", textAlign: "center", color: "#059669", fontWeight: "700", background: "#f0fdf4", borderRadius: "10px" }}>
                ✅ {tx("جميع الأكياس في المخزون ضمن فترة الصلاحية الآمنة.", "All units are within safe expiry thresholds.")}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" }}>
                {expiryAlerts.map(({ unit, daysLeft, isExpired }) => (
                  <div
                    key={unit.id}
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      border: `1.5px solid ${isExpired ? "#ef4444" : "#f59e0b"}`,
                      background: isExpired ? "#fef2f2" : "#fffbeb",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: "900", fontSize: "0.86rem", color: "#0f172a" }} dir="ltr">
                        #{unit.bagNumber} ({unit.bloodGroup})
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "#475569", fontWeight: "700" }}>
                        {formatComponent(unit.component)} • {formatDate(unit.expiryDate)}
                      </div>
                      <div style={{ fontSize: "0.74rem", fontWeight: "900", color: isExpired ? "#dc2626" : "#b45309", marginTop: "2px" }}>
                        {isExpired ? tx("منتهي الصلاحية!", "EXPIRED!") : tx(`متبقي ${daysLeft} يوم`, `${daysLeft} day(s) left`)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitForDiscard(unit);
                        setShowDiscardModal(true);
                      }}
                      style={{
                        background: "#dc2626",
                        color: "#ffffff",
                        border: "none",
                        padding: "6px 10px",
                        borderRadius: "8px",
                        fontSize: "0.74rem",
                        fontWeight: "800",
                        cursor: "pointer",
                      }}
                    >
                      🗑️ {tx("إعدام", "Discard")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: RECEPTION & PATIENT AFFAIRS ==================== */}
      {activeTab === "reception" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setReceptionSubTab("cases")}
              style={{
                padding: "9px 16px",
                borderRadius: "10px",
                border: "none",
                background: receptionSubTab === "cases" ? "#0f766e" : "#ffffff",
                color: receptionSubTab === "cases" ? "#ffffff" : "#334155",
                fontWeight: "800",
                cursor: "pointer",
              }}
            >
              📋 {tx("تسجيل واستقبال الحالات وطلبات نقل الدم", "Patient Admissions & Transfusion Requests")}
            </button>
            <button
              type="button"
              onClick={() => setReceptionSubTab("donors")}
              style={{
                padding: "9px 16px",
                borderRadius: "10px",
                border: "none",
                background: receptionSubTab === "donors" ? "#be123c" : "#ffffff",
                color: receptionSubTab === "donors" ? "#ffffff" : "#334155",
                fontWeight: "800",
                cursor: "pointer",
              }}
            >
              👥 {tx("سجل المتبرعين الداخليين وسحب الدم", "Internal Donors & Phlebotomy")} ({donors.length})
            </button>
          </div>

          {receptionSubTab === "cases" ? (
            <RegistrationTab
              session={initialSession}
              cases={patientCases}
              units={units}
              hideOrderFormButton
              onRefresh={refreshAll}
              onStartCrossMatch={(c) => {
                setSelectedCaseForAction(c);
                setLabSubTab("compatibility");
                setActiveTab("lab");
              }}
              onDirectIssue={(c) => handleOpenIssueModal(null, "INTERNAL", c)}
              onOpenOrderInvoice={(c) => {
                const matched = issuances.find(
                  (iss) =>
                    (iss.notes || "").toUpperCase().includes((c.caseNumber || "").toUpperCase()) ||
                    (c.assignedBags && iss.unit?.bagNumber && c.assignedBags.includes(iss.unit.bagNumber))
                );
                if (!matched) {
                  alert(tx("لا توجد أكياس مصروفة لهذا الطلب بعد.", "No dispensed bags for this order yet."));
                  return;
                }
                setSelectedIssuanceForInvoice(matched);
                setShowSalesInvoiceModal(true);
              }}
            />
          ) : (
            <div style={{ background: "#ffffff", borderRadius: "16px", padding: "18px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "900", color: "#0f172a" }}>
                  👥 {tx("سجل المتبرعين الداخليين وسحب أكياس الدم", "Internal Blood Donors & Phlebotomy")}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddDonorModal(true)}
                  style={{
                    background: "linear-gradient(135deg, #be123c, #9f1239)",
                    color: "#ffffff",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: "10px",
                    fontWeight: "800",
                    cursor: "pointer",
                  }}
                >
                  ➕ {tx("تسجيل متبرع جديد", "Register New Donor")}
                </button>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.84rem" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                      <th style={{ padding: "8px 10px" }}>{tx("الكود", "Code")}</th>
                      <th style={{ padding: "8px 10px" }}>{tx("اسم المتبرع", "Donor Name")}</th>
                      <th style={{ padding: "8px 10px" }}>{tx("الرقم القومي", "National ID")}</th>
                      <th style={{ padding: "8px 10px" }}>{tx("الهاتف", "Phone")}</th>
                      <th style={{ padding: "8px 10px" }}>{tx("الفصيلة", "Group")}</th>
                      <th style={{ padding: "8px 10px" }}>{tx("إجراءات السحب والباركود", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donors.map((d) => (
                      <tr key={d.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "8px 10px", fontWeight: "800", color: "#be123c" }}>{d.donorCode}</td>
                        <td style={{ padding: "8px 10px", fontWeight: "800" }}>{d.name}</td>
                        <td style={{ padding: "8px 10px" }}>{d.nationalId || "—"}</td>
                        <td style={{ padding: "8px 10px" }}>{d.phone || "—"}</td>
                        <td style={{ padding: "8px 10px", fontWeight: "900" }}>{d.bloodGroup || "—"}</td>
                        <td style={{ padding: "8px 10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => setSelectedDonorForDraw(d)}
                            style={{ background: "#be123c", color: "#ffffff", border: "none", padding: "5px 10px", borderRadius: "6px", fontWeight: "800", fontSize: "0.76rem", cursor: "pointer" }}
                          >
                            💉 {tx("سحب تبرع", "Draw Blood")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBarcodeLabelData({
                                personName: "",
                                bloodGroup: d.bloodGroup || "O+",
                                bagNumber: d.donorCode.replace("DNR-", "") || "1001",
                                barcodeCode: `${d.donorCode}/2026`,
                                component: "",
                                labelStage: "DONOR_BAG",
                                labelDate: new Date().toLocaleDateString("en-GB"),
                              });
                              setShowBarcodeModal(true);
                            }}
                            style={{ background: "#ffffff", border: "1px solid #cbd5e1", color: "#0f172a", padding: "5px 10px", borderRadius: "6px", fontWeight: "700", fontSize: "0.76rem", cursor: "pointer" }}
                          >
                            🏷️ {tx("باركود الكيس", "Bag Barcode")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: UNIFIED LAB, SEROLOGY, COMPONENTS, RELEASE & COMPATIBILITY ==================== */}
      {activeTab === "lab" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setLabSubTab("processing")}
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: labSubTab === "processing" ? "#0f766e" : "#ffffff",
                  color: labSubTab === "processing" ? "#ffffff" : "#334155",
                  fontWeight: "800",
                  cursor: "pointer",
                }}
              >
                🧪 {tx("السيرولوجي وفصل المشتقات والإفراج", "Serology, Components & Batch Release")} ({pendingLabUnits.length})
              </button>
              <button
                type="button"
                onClick={() => setLabSubTab("compatibility")}
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: labSubTab === "compatibility" ? "#be123c" : "#ffffff",
                  color: labSubTab === "compatibility" ? "#ffffff" : "#334155",
                  fontWeight: "800",
                  cursor: "pointer",
                }}
              >
                🔬 {tx("التوافق والصرف السريع", "Cross-Match & Issue")}
              </button>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setShowBatchReleaseModal(true)}
                style={{
                  background: "linear-gradient(135deg, #059669, #047857)",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 14px",
                  borderRadius: "10px",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                ✅ {tx("الإفراج عن التشغيلة (Batch Release)", "Batch Release + ISBT 128")}
              </button>
              <button
                type="button"
                onClick={() => setShowInflowModal(true)}
                style={{
                  background: "#0284c7",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 14px",
                  borderRadius: "10px",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                📥 {tx("توريد واستلام خارجي", "External Inflow")}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("shipping")}
                style={{
                  background: "#7c3aed",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 14px",
                  borderRadius: "10px",
                  fontWeight: "800",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                }}
              >
                🚚 {tx("شحن وتوزيع للمستشفيات", "Hospital Shipping")}
              </button>
            </div>
          </div>

          {labSubTab === "processing" ? (
            <div style={{ background: "#ffffff", borderRadius: "16px", padding: "18px", border: "1px solid #e2e8f0" }}>
              <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: "900", color: "#0f172a" }}>
                🧪 {tx("الأكياس المسحوبة وقيد الفحص (اعتماد السيرولوجي + فصل المشتقات + الإفراج)", "Drawn Bags Pending Serology, Splitting & Release")}
              </h3>

              {pendingLabUnits.length === 0 ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px" }}>
                  {tx("لا توجد أكياس قيد المعمل حالياً. عند سحب كيس من تبويب المتبرعين سيظهر هنا فوراً.", "No bags pending lab processing. Draw a donor bag to see it here.")}
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.84rem" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "8px 10px" }}>{tx("رقم الكيس", "Bag No.")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("رقم التيوب", "Tube No.")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الفصيلة", "Group")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("المشتق", "Component")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الحالة", "Status")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الإجراءات", "Actions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingLabUnits.map((u) => (
                        <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "8px 10px", fontWeight: "900" }} dir="ltr">#{u.bagNumber}</td>
                          <td style={{ padding: "8px 10px" }}>{u.lineNo || "—"}</td>
                          <td style={{ padding: "8px 10px", fontWeight: "900", color: "#be123c" }}>{u.bloodGroup}</td>
                          <td style={{ padding: "8px 10px" }}>{formatComponent(u.component)}</td>
                          <td style={{ padding: "8px 10px" }}>{formatStatus(u.status)}</td>
                          <td style={{ padding: "8px 10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              onClick={() => setSelectedUnitForProcess(u)}
                              style={{ background: "#0f766e", color: "#ffffff", border: "none", padding: "5px 10px", borderRadius: "6px", fontWeight: "800", fontSize: "0.76rem", cursor: "pointer" }}
                            >
                              🧬 {tx("فحص وفصل مشتقات", "Serology & Split")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUnitForDiscard(u);
                                setShowDiscardModal(true);
                              }}
                              style={{ background: "#fee2e2", color: "#b91c1c", border: "1px solid #fecaca", padding: "5px 10px", borderRadius: "6px", fontWeight: "800", fontSize: "0.76rem", cursor: "pointer" }}
                            >
                              🗑️ {tx("إعدام", "Discard")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <CompatibilityTab
              units={units}
              issuances={issuances}
              patientCases={patientCases}
              selectedCase={selectedCaseForAction}
              defaultEmployeeName={initialSession?.name}
              onClearSelectedCase={() => setSelectedCaseForAction(null)}
              onOpenIssueModal={handleOpenIssueModal}
              onSaveCrossMatch={async (data) => {
                const res = await saveCrossMatchTest(data);
                if (res.success) {
                  await refreshAll();
                  return true;
                }
                alert(res.error || tx("فشل حفظ التوافق", "Failed to save cross-match"));
                return false;
              }}
              onRefreshData={refreshAll}
            />
          )}
        </div>
      )}

      {/* ==================== TAB 4: ISSUING, INFLOW, SHIPPING & DISPOSALS ==================== */}
      {activeTab === "issuing" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Action Bar */}
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", background: "#ffffff", padding: "14px", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
            <button
              type="button"
              onClick={() => handleOpenIssueModal(null, "INTERNAL")}
              style={{ background: "#be123c", color: "#ffffff", border: "none", padding: "9px 16px", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
            >
              📤 {tx("صرف كيس بالباركود لمريض", "Dispense by Barcode")}
            </button>
            <button
              type="button"
              onClick={() => setShowInflowModal(true)}
              style={{ background: "#0284c7", color: "#ffffff", border: "none", padding: "9px 16px", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
            >
              📥 {tx("شراء / توريد خارجي للمخزون", "External Purchase / Inflow")}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("shipping")}
              style={{ background: "#7c3aed", color: "#ffffff", border: "none", padding: "9px 16px", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
            >
              🚚 {tx("شحن وتوزيع للمستشفيات", "Hospital Shipping")}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedUnitForDiscard(issuableUnits[0] || units[0] || null);
                setShowDiscardModal(true);
              }}
              style={{ background: "#dc2626", color: "#ffffff", border: "none", padding: "9px 16px", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
            >
              🗑️ {tx("إعدام كيس (مفتوح / منتهي / مكسور)", "Discard Bag")}
            </button>
          </div>

          {/* Clickable Financial Action Filter Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px" }}>
            <button
              type="button"
              onClick={() => setIssuingFilterPayment("ALL")}
              style={{
                background: issuingFilterPayment === "ALL" ? "#eff6ff" : "#ffffff",
                padding: "12px 14px",
                borderRadius: "12px",
                border: issuingFilterPayment === "ALL" ? "2px solid #2563eb" : "1px solid #e2e8f0",
                textAlign: "right",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: "0.74rem", color: "#64748b", fontWeight: "800" }}>{tx("إجمالي الصرف (الكل)", "All Dispensed")}</div>
              <div style={{ fontSize: "1.15rem", fontWeight: "900", color: "#0f172a" }}>
                {issuances.length} {tx("كيس", "bags")} • {issuances.reduce((s, i) => s + Number(i.price || 0), 0).toLocaleString()} {tx("ج.م", "EGP")}
              </div>
            </button>
            {Object.entries(issuingFinanceStats).map(([k, v]) => {
              const active = issuingFilterPayment === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setIssuingFilterPayment(active ? "ALL" : k)}
                  style={{
                    background: active ? "#f0fdf4" : "#ffffff",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: active ? "2px solid #059669" : "1px solid #e2e8f0",
                    textAlign: "right",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: "0.74rem", color: "#64748b", fontWeight: "800" }}>{k}</div>
                  <div style={{ fontSize: "1.15rem", fontWeight: "900", color: "#0f172a" }}>
                    {v.count} {tx("كيس", "bags")} • {v.total.toLocaleString()} {tx("ج.م", "EGP")}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Issuances Table */}
          <div style={{ background: "#ffffff", borderRadius: "16px", padding: "18px", border: "1px solid #e2e8f0" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: "900", color: "#0f172a" }}>
              🧾 {tx("سجل الصرف والشحن والفواتير المجمعة", "Dispensing, Shipping & Grouped Invoices")}
            </h3>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.82rem" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                    <th style={{ padding: "8px 10px" }}>{tx("رقم الإذن", "Voucher")}</th>
                    <th style={{ padding: "8px 10px" }}>{tx("المريض / الجهة", "Patient / Hospital")}</th>
                    <th style={{ padding: "8px 10px" }}>{tx("الكيس", "Bag")}</th>
                    <th style={{ padding: "8px 10px" }}>{tx("المعاملة المالية", "Payment")}</th>
                    <th style={{ padding: "8px 10px" }}>{tx("المبلغ", "Price")}</th>
                    <th style={{ padding: "8px 10px" }}>{tx("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {issuances
                    .filter((iss) => issuingFilterPayment === "ALL" || (iss.financialAction || "CASH") === issuingFilterPayment)
                    .slice(0, 50)
                    .map((iss) => (
                    <tr key={iss.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "8px 10px", fontFamily: "monospace", fontWeight: "800" }}>{iss.issuanceNumber}</td>
                      <td style={{ padding: "8px 10px", fontWeight: "800" }}>{iss.patientName}</td>
                      <td style={{ padding: "8px 10px", fontWeight: "800" }} dir="ltr">#{iss.unit?.bagNumber || "—"} ({formatComponent(iss.unit?.component)})</td>
                      <td style={{ padding: "8px 10px" }}>{iss.financialAction}</td>
                      <td style={{ padding: "8px 10px", fontWeight: "800" }}>{Number(iss.price || 0).toLocaleString()} {tx("ج.م", "EGP")}</td>
                      <td style={{ padding: "8px 10px", display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIssuanceForInvoice(iss);
                            setShowSalesInvoiceModal(true);
                          }}
                          style={{ background: "#eff6ff", border: "1px solid #3b82f6", color: "#1d4ed8", padding: "4px 8px", borderRadius: "6px", fontWeight: "800", fontSize: "0.74rem", cursor: "pointer" }}
                        >
                          🧾 {tx("فاتورة", "Invoice")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBarcodeLabelData({
                              personName: iss.patientName,
                              medicalRecordNo: iss.medicalRecordNo || "",
                              bloodGroup: iss.patientBloodGroup || iss.unit?.bloodGroup || "O+",
                              bagNumber: iss.unit?.bagNumber || "—",
                              barcodeCode: (iss.unit?.barcode || "").replace(/\*/g, "") || `${iss.unit?.bagNumber}/2026`,
                              component: iss.unit?.component || "Packed RBCs",
                              labelStage: "FINAL_ISSUE",
                            });
                            setShowBarcodeModal(true);
                          }}
                          style={{ background: "#fff1f2", border: "1px solid #be123c", color: "#be123c", padding: "4px 8px", borderRadius: "6px", fontWeight: "800", fontSize: "0.74rem", cursor: "pointer" }}
                        >
                          🏷️ {tx("باركود", "Barcode")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Disposal Logs */}
          <div style={{ background: "#ffffff", borderRadius: "16px", padding: "18px", border: "1px solid #e2e8f0" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: "900", color: "#991b1b" }}>
              🗑️ {tx("سجل إعدامات الدم ومشتقاته", "Blood & Component Disposal Logs")} ({disposalLogs.length})
            </h3>
            <div style={{ fontSize: "0.8rem", color: "#475569" }}>
              {disposalLogs.slice(0, 10).map((log) => (
                <div key={log.id} style={{ padding: "6px 0", borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                  <span><strong>#{log.bagNumber}</strong> ({log.bloodGroup}) — {log.reason}</span>
                  <span>{log.chemistName} • {formatDate(log.disposalDate || log.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {selectedDonorForDraw && (
        <DonorPhlebotomyModal
          donor={selectedDonorForDraw}
          defaultChemistName={initialSession?.name}
          onClose={() => setSelectedDonorForDraw(null)}
          onSuccess={async (_unit: any, msg: string) => {
            setSelectedDonorForDraw(null);
            setFeedback({ type: "success", msg: typeof msg === "string" ? msg : tx("✅ تم تسجيل سحب الكيس بنجاح.", "✅ Bag phlebotomy recorded successfully.") });
            await refreshAll();
            setLabSubTab("processing");
            setActiveTab("lab");
          }}
        />
      )}

      {selectedUnitForProcess && (
        <ComponentProcessingModal
          unit={selectedUnitForProcess}
          defaultChemistName={initialSession?.name}
          allowInlineSerology
          onClose={() => setSelectedUnitForProcess(null)}
          onSuccess={async (createdUnits) => {
            setSelectedUnitForProcess(null);
            setFeedback({
              type: "success",
              msg: tx(
                `✅ تم اعتماد الفصيلة وفصل ${Array.isArray(createdUnits) ? createdUnits.length : 1} مشتق بنجاح.`,
                `✅ Confirmed blood group & processed ${Array.isArray(createdUnits) ? createdUnits.length : 1} component(s).`
              ),
            });
            await refreshAll();
          }}
        />
      )}

      {showBatchReleaseModal && (
        <BatchReleaseModal
          units={units}
          defaultChemistName={initialSession?.name}
          onClose={() => setShowBatchReleaseModal(false)}
          onSuccess={async (_count, msg, releasedUnits) => {
            setShowBatchReleaseModal(false);
            if (releasedUnits && releasedUnits.length > 0) {
              printBatchISBTLabels(releasedUnits, { isEn });
            }
            setFeedback({ type: "success", msg });
            await refreshAll();
          }}
        />
      )}

      {showBarcodeModal && barcodeLabelData && (
        <BloodBarcodeModal
          initialData={barcodeLabelData}
          onClose={() => setShowBarcodeModal(false)}
        />
      )}

      {showIsbtModal && selectedUnitForIsbt && (
        <ISBTBagLabelModal
          unit={selectedUnitForIsbt}
          onClose={() => {
            setShowIsbtModal(false);
            setSelectedUnitForIsbt(null);
          }}
        />
      )}

      {showSalesInvoiceModal && selectedIssuanceForInvoice && (
        <BloodSalesInvoiceModal
          issuance={selectedIssuanceForInvoice}
          allIssuances={issuances}
          onClose={() => {
            setShowSalesInvoiceModal(false);
            setSelectedIssuanceForInvoice(null);
          }}
        />
      )}

      {showDiscardModal && (
        <DiscardModal
          unit={selectedUnitForDiscard}
          units={units.filter((u) => u.status !== "ISSUED" && u.status !== "DISCARDED")}
          defaultChemistName={initialSession?.name}
          loading={loading}
          onClose={() => {
            setShowDiscardModal(false);
            setSelectedUnitForDiscard(null);
          }}
          onSubmit={handleDiscardSubmit}
        />
      )}

      {/* Modal: Add Donor */}
      {showAddDonorModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.7)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <form onSubmit={handleAddDonorSubmit} style={{ background: "#ffffff", borderRadius: "16px", padding: "22px", width: "100%", maxWidth: "460px" }}>
            <h3 style={{ margin: "0 0 14px", fontWeight: "900" }}>➕ {tx("تسجيل متبرع جديد", "Register New Donor")}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input required placeholder={tx("اسم المتبرع *", "Donor Name *")} value={donorForm.name} onChange={(e) => setDonorForm({ ...donorForm, name: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: "8px" }}>
                <input placeholder={tx("الرقم القومي", "National ID")} value={donorForm.nationalId} onChange={(e) => setDonorForm({ ...donorForm, nationalId: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1", width: "100%", boxSizing: "border-box" }} />
                <input type="number" min="18" max="65" placeholder={tx("السن", "Age")} value={donorForm.age} onChange={(e) => setDonorForm({ ...donorForm, age: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1", width: "100%", boxSizing: "border-box" }} />
              </div>
              <input placeholder={tx("رقم الهاتف", "Phone")} value={donorForm.phone} onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <select value={donorForm.bloodGroup} onChange={(e) => setDonorForm({ ...donorForm, bloodGroup: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700" }}>
                <option value="لم تحدد (Undetected)">{tx("⏳ قيد التنفيذ / لم تحدد (تُحدد في المعمل)", "⏳ Pending / Undetected (Lab Typing)")}</option>
                {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <textarea placeholder={tx("ملاحظات", "Notes")} value={donorForm.medicalNotes} onChange={(e) => setDonorForm({ ...donorForm, medicalNotes: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "14px" }}>
              <button type="button" onClick={() => setShowAddDonorModal(false)} style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff" }}>{tx("إلغاء", "Cancel")}</button>
              <button type="submit" disabled={loading} style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#be123c", color: "#ffffff", fontWeight: "800" }}>{tx("حفظ", "Save")}</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: External Purchase / Inflow */}
      {showInflowModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.7)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <form onSubmit={handleInflowSubmit} style={{ background: "#ffffff", borderRadius: "16px", padding: "22px", width: "100%", maxWidth: "520px" }}>
            <h3 style={{ margin: "0 0 14px", fontWeight: "900" }}>📥 {tx("توريد واستلام كيس دم من الخارج", "External Blood Unit Inflow")}</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <input required placeholder={tx("رقم الكيس *", "Bag Number *")} value={inflowForm.bagNumber} onChange={(e) => setInflowForm({ ...inflowForm, bagNumber: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <input placeholder={tx("رقم التيوب (Line No)", "Tube / Line No")} value={inflowForm.lineNo} onChange={(e) => setInflowForm({ ...inflowForm, lineNo: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <select value={inflowForm.bloodGroup} onChange={(e) => setInflowForm({ ...inflowForm, bloodGroup: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <select value={inflowForm.component} onChange={(e) => setInflowForm({ ...inflowForm, component: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                <option value="Packed Rbcs sagM">PRBCs SAGM</option>
                <option value="PRBCS CPDA">PRBCs CPDA</option>
                <option value="FFP">FFP (بلازما طازجة)</option>
                <option value="FP">FP (بلازما مجمدة)</option>
                <option value="Platelets">Platelets (صفائح)</option>
              </select>
              <input placeholder={tx("جهة التوريد / المورد", "Supplier")} value={inflowForm.supplierName} onChange={(e) => setInflowForm({ ...inflowForm, supplierName: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <input placeholder={tx("اسم الكيميائي", "Chemist")} value={inflowForm.chemistName} onChange={(e) => setInflowForm({ ...inflowForm, chemistName: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <input type="date" value={inflowForm.donationDate} onChange={(e) => setInflowForm({ ...inflowForm, donationDate: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <input type="date" value={inflowForm.expiryDate} onChange={(e) => setInflowForm({ ...inflowForm, expiryDate: e.target.value })} style={{ padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              <input type="number" min="0" placeholder={tx("سعر الشراء (ج.م)", "Purchase Price (EGP)")} value={inflowForm.purchasePrice || ""} onChange={(e) => setInflowForm({ ...inflowForm, purchasePrice: Number(e.target.value) || 0 })} style={{ gridColumn: "1 / -1", padding: "9px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "14px" }}>
              <button type="button" onClick={() => setShowInflowModal(false)} style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff" }}>{tx("إلغاء", "Cancel")}</button>
              <button type="submit" disabled={loading} style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#0284c7", color: "#ffffff", fontWeight: "800" }}>{tx("حفظ وإضافة للمخزون", "Save to Stock")}</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Issue / Dispense by Barcode */}
      {showIssueModal && selectedUnitForIssue && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.72)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <form onSubmit={handleIssueSubmit} style={{ background: "#ffffff", borderRadius: "16px", padding: "22px", width: "100%", maxWidth: "600px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, fontWeight: "900", color: "#be123c" }}>📤 {tx("صرف / بيع كيس بالباركود", "Dispense / Ship Blood Bag")}</h3>
              <button type="button" onClick={() => setShowIssueModal(false)} style={{ background: "none", border: "none", fontSize: "1.1rem", cursor: "pointer" }}>✕</button>
            </div>

            {/* Barcode Scan + Dropdown */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: "8px", marginBottom: "8px" }}>
              <input
                type="text"
                value={issueScanInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setIssueScanInput(val);
                  const clean = val.trim().replace(/^\*+|\*+$/g, "").toLowerCase();
                  if (!clean) return;
                  const exact = issuableUnits.find(
                    (u) =>
                      (u.bagNumber || "").toLowerCase() === clean ||
                      (u.barcode || "").replace(/^\*+|\*+$/g, "").toLowerCase() === clean
                  );
                  if (exact) {
                    setSelectedUnitForIssue(exact);
                    setIssueForm((prev) => ({ ...prev, unitId: exact.id }));
                    setIssueScanStatus(`✅ #${exact.bagNumber} (${formatComponent(exact.component)})`);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder={tx("📷 امسح باركود الكيس...", "📷 Scan bag barcode...")}
                style={{ padding: "8px", borderRadius: "8px", border: "1.5px solid #0284c7", background: "#f0f9ff", fontWeight: "700" }}
              />
              <select
                value={selectedUnitForIssue.id}
                onChange={(e) => {
                  const u = issuableUnits.find((x) => x.id === Number(e.target.value));
                  if (u) {
                    setSelectedUnitForIssue(u);
                    setIssueForm((prev) => ({ ...prev, unitId: u.id }));
                  }
                }}
                style={{ padding: "8px", borderRadius: "8px", border: "1.5px solid #be123c", background: "#fff1f2", fontWeight: "800" }}
              >
                {issuableUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    #{u.bagNumber} — {formatComponent(u.component)} ({u.bloodGroup})
                  </option>
                ))}
              </select>
            </div>
            {issueScanStatus && <div style={{ fontSize: "0.78rem", color: "#059669", fontWeight: "800", marginBottom: "8px" }}>{issueScanStatus}</div>}

            {/* Mode Switch */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "6px", marginBottom: "10px" }}>
              {(["INTERNAL", "GOV_HOSPITAL", "PRIVATE_HOSPITAL"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setIssueMode(m);
                    setIssueForm((prev) => ({
                      ...prev,
                      patientName:
                        m === "GOV_HOSPITAL"
                          ? "مستشفى حكومي"
                          : m === "PRIVATE_HOSPITAL"
                          ? "مستشفى خاص"
                          : "",
                      hospitalLocation:
                        m === "GOV_HOSPITAL"
                          ? "مستشفى حكومي معتمد"
                          : m === "PRIVATE_HOSPITAL"
                          ? "مستشفى خاص معتمد"
                          : "",
                      receiverName:
                        m === "GOV_HOSPITAL"
                          ? "مندوب المستشفى الحكومي"
                          : m === "PRIVATE_HOSPITAL"
                          ? "مندوب المستشفى الخاص"
                          : "",
                      financialAction: m === "INTERNAL" ? "CASH" : m,
                      price: m === "GOV_HOSPITAL" ? 350 : m === "PRIVATE_HOSPITAL" ? 750 : 650,
                    }));
                  }}
                  style={{
                    padding: "7px",
                    borderRadius: "8px",
                    border: issueMode === m ? "2px solid #0f766e" : "1px solid #cbd5e1",
                    background: issueMode === m ? "#ccfbf1" : "#ffffff",
                    fontWeight: "800",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  {m === "INTERNAL" ? tx("مريض داخلي", "Internal Patient") : m === "GOV_HOSPITAL" ? tx("مستشفى حكومي", "Gov Hospital") : tx("مستشفى خاص", "Private Hospital")}
                </button>
              ))}
            </div>

            {/* Auto-Select Registered Patient Case (Dropdown + Case Barcode Scan) */}
            {issueMode === "INTERNAL" && (
              <div style={{ background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "10px", padding: "10px 12px", marginBottom: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: "800", color: "#166534" }}>
                    🔍 {tx("اختيار المريض من حالات الاستقبال المسجلة (أو مسح باركود الطلب):", "Select Registered Patient Case (or Scan Order Barcode):")}
                  </span>
                  <span style={{ fontSize: "0.72rem", fontWeight: "700", color: "#15803d" }}>
                    ({patientCases.length} {tx("حالة", "cases")})
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.3fr", gap: "8px" }}>
                  <input
                    type="text"
                    value={caseScanInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCaseScanInput(val);
                      const q = val.trim().replace(/^\*+|\*+$/g, "").toLowerCase();
                      if (!q) return;
                      const found = patientCases.find(
                        (c) =>
                          (c.caseNumber || "").toLowerCase() === q ||
                          (c.medicalRecordNo || "").toLowerCase() === q ||
                          (c.nationalId || "").toLowerCase() === q
                      );
                      if (found) {
                        setSelectedCaseForIssue(found);
                        setIssueForm((prev) => ({
                          ...prev,
                          patientName: found.patientName || "",
                          medicalRecordNo: found.medicalRecordNo || found.nationalId || "",
                          patientBloodGroup: found.bloodGroup && found.bloodGroup !== "PENDING" ? found.bloodGroup : prev.patientBloodGroup,
                          hospitalLocation: found.hospitalLocation || prev.hospitalLocation,
                          doctorName: found.doctorName || prev.doctorName,
                          financialAction: found.financialAction || "CASH",
                          notes: found.caseNumber ? `طلب حالة رقم: ${found.caseNumber}` : prev.notes,
                        }));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const q = caseScanInput.trim().replace(/^\*+|\*+$/g, "").toLowerCase();
                        if (!q) return;
                        const found = patientCases.find(
                          (c) =>
                            (c.caseNumber || "").toLowerCase().includes(q) ||
                            (c.medicalRecordNo || "").toLowerCase().includes(q) ||
                            (c.nationalId || "").toLowerCase().includes(q) ||
                            (c.patientName || "").toLowerCase().includes(q)
                        );
                        if (found) {
                          setSelectedCaseForIssue(found);
                          setIssueForm((prev) => ({
                            ...prev,
                            patientName: found.patientName || "",
                            medicalRecordNo: found.medicalRecordNo || found.nationalId || "",
                            patientBloodGroup: found.bloodGroup && found.bloodGroup !== "PENDING" ? found.bloodGroup : prev.patientBloodGroup,
                            hospitalLocation: found.hospitalLocation || prev.hospitalLocation,
                            doctorName: found.doctorName || prev.doctorName,
                            financialAction: found.financialAction || "CASH",
                            notes: found.caseNumber ? `طلب حالة رقم: ${found.caseNumber}` : prev.notes,
                          }));
                        }
                      }
                    }}
                    placeholder={tx("📷 باركود الطلب / الرقم الطبي...", "📷 Order barcode / MRN...")}
                    style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #16a34a", background: "#ffffff", fontSize: "0.78rem", fontWeight: "700" }}
                  />

                  <select
                    value={selectedCaseForIssue ? selectedCaseForIssue.id : ""}
                    onChange={(e) => {
                      const found = patientCases.find((c) => String(c.id) === e.target.value);
                      if (!found) {
                        setSelectedCaseForIssue(null);
                        return;
                      }
                      setSelectedCaseForIssue(found);
                      setIssueForm((prev) => ({
                        ...prev,
                        patientName: found.patientName || "",
                        medicalRecordNo: found.medicalRecordNo || found.nationalId || "",
                        patientBloodGroup: found.bloodGroup && found.bloodGroup !== "PENDING" ? found.bloodGroup : prev.patientBloodGroup,
                        hospitalLocation: found.hospitalLocation || prev.hospitalLocation,
                        doctorName: found.doctorName || prev.doctorName,
                        financialAction: found.financialAction || "CASH",
                        notes: found.caseNumber ? `طلب حالة رقم: ${found.caseNumber}` : prev.notes,
                      }));
                    }}
                    style={{ padding: "7px 10px", borderRadius: "8px", border: "1.5px solid #16a34a", background: "#ffffff", fontSize: "0.80rem", fontWeight: "800", color: "#0f172a" }}
                  >
                    <option value="">{tx("-- اختر المريض من الحالات المسجلة --", "-- Select Registered Patient --")}</option>
                    {patientCases.map((c) => (
                      <option key={c.id} value={c.id}>
                        👤 {c.patientName} • {c.medicalRecordNo || c.nationalId || "—"} • [{c.caseNumber}] ({c.bloodGroup || "—"})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <datalist id="govHospitalList">
              <option value="مستشفى قصر العيني التعليمي" />
              <option value="مستشفى الدمرداش الجامعي" />
              <option value="مستشفى الحسين الجامعي" />
              <option value="مستشفى المنيرة العام" />
              <option value="معهد ناصر للبحوث والعلاج" />
              <option value="مستشفى أحمد ماهر التعليمي" />
              <option value="مستشفى الساحل التعليمي" />
              <option value="مستشفى حميات إمبابة" />
              <option value="مستشفى الزهراء الجامعي" />
              <option value="مستشفى المطرية التعليمي" />
              <option value="مستشفى بولاق الدكرور العام" />
            </datalist>
            <datalist id="privateHospitalList">
              <option value="مستشفى دار الفؤاد - 6 أكتوبر" />
              <option value="مستشفى دار الفؤاد - مدينة نصر" />
              <option value="مستشفى السلام الدولي - المعادي" />
              <option value="مستشفى كليوباترا - مصر الجديدة" />
              <option value="مستشفى الشروق - المهندسين" />
              <option value="مستشفى النزهة الدولي" />
              <option value="مستشفى أندلسية - المعادي" />
              <option value="مستشفى مصر الدولي" />
              <option value="المستشفى الجوي التخصصي - التجمع" />
              <option value="مستشفى الصفا - المهندسين" />
              <option value="مستشفى العربي - المنوفية" />
            </datalist>

            {issueMode === "GOV_HOSPITAL" ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#1e40af" }}>
                    {tx("اسم المستشفى الحكومي / جهة التحويل *", "Gov Hospital / Entity Name *")}
                  </label>
                  <input
                    required
                    list="govHospitalList"
                    placeholder={tx("اختر أو اكتب اسم المستشفى الحكومي", "Select or type gov hospital")}
                    value={issueForm.patientName}
                    onChange={(e) => setIssueForm({ ...issueForm, patientName: e.target.value, hospitalLocation: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1.5px solid #93c5fd", background: "#eff6ff" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("رقم طلب التوريد / أمر الصرف الحكومي", "Gov Supply / Issue Order No.")}
                  </label>
                  <input
                    placeholder="REQ-GOV-2026/89"
                    value={issueForm.medicalRecordNo}
                    onChange={(e) => setIssueForm({ ...issueForm, medicalRecordNo: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("مندوب الاستلام / فني التحويل", "Receiving Agent / Transfer Tech")}
                  </label>
                  <input
                    placeholder={tx("اسم المندوب والرقم القومي", "Agent Name & National ID")}
                    value={issueForm.receiverName}
                    onChange={(e) => setIssueForm({ ...issueForm, receiverName: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#1d4ed8" }}>
                    {tx("سعر البيع المعتمد (ج.م) *", "Approved Sale Price (EGP) *")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={issueForm.price}
                    onChange={(e) => setIssueForm({ ...issueForm, price: Number(e.target.value) || 0 })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #93c5fd", fontWeight: "800", color: "#1d4ed8" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("سيارة الإسعاف / إذن النقل الطبي", "Ambulance Plate / Transport Permit")}
                  </label>
                  <input
                    placeholder={tx("رقم سيارة الإسعاف أو إذن النقل", "Ambulance Plate or Permit No.")}
                    value={issueForm.doctorName}
                    onChange={(e) => setIssueForm({ ...issueForm, doctorName: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("نتيجة التوافق (Cross-Match)", "Cross-Match Result")}
                  </label>
                  <select
                    value={issueForm.crossMatchResult}
                    onChange={(e) => setIssueForm({ ...issueForm, crossMatchResult: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  >
                    <option value="COMPATIBLE">{tx("متوافق 100% (Compatible)", "100% Compatible")}</option>
                    <option value="EMERGENCY_UNMATCHED">{tx("طوارئ إنقاذ حياة (Emergency Unmatched)", "Emergency Life-Saving Unmatched")}</option>
                  </select>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <input
                    placeholder={tx("ملاحظات / رقم الطلب", "Notes / Request No.")}
                    value={issueForm.notes}
                    onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
              </div>
            ) : issueMode === "PRIVATE_HOSPITAL" ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#7e22ce" }}>
                    {tx("اسم المستشفى / المركز الخاص المستلم *", "Private Hospital / Center Name *")}
                  </label>
                  <input
                    required
                    list="privateHospitalList"
                    placeholder={tx("اختر أو اكتب اسم المستشفى الخاص", "Select or type private hospital")}
                    value={issueForm.patientName}
                    onChange={(e) => setIssueForm({ ...issueForm, patientName: e.target.value, hospitalLocation: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1.5px solid #d8b4fe", background: "#faf5ff" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("رقم فاتورة المبيعات / أمر التوريد", "Sales Invoice / Supply Order No.")}
                  </label>
                  <input
                    placeholder="INV-PVT-2026/041"
                    value={issueForm.medicalRecordNo}
                    onChange={(e) => setIssueForm({ ...issueForm, medicalRecordNo: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("اسم المستلم / فني التحويل", "Receiver Name / Transfer Tech")}
                  </label>
                  <input
                    placeholder={tx("اسم فني بنك الدم أو المندوب", "Technician or agent name")}
                    value={issueForm.receiverName}
                    onChange={(e) => setIssueForm({ ...issueForm, receiverName: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#7e22ce" }}>
                    {tx("سعر البيع للقطاع الخاص (ج.م) *", "Private Sector Sale Price (EGP) *")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={issueForm.price}
                    onChange={(e) => setIssueForm({ ...issueForm, price: Number(e.target.value) || 0 })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #d8b4fe", fontWeight: "800", color: "#7e22ce" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("سيارة الإسعاف / إذن النقل الطبي", "Ambulance Plate / Transport Permit")}
                  </label>
                  <input
                    placeholder={tx("رقم سيارة الإسعاف أو إذن النقل", "Ambulance Plate or Permit No.")}
                    value={issueForm.doctorName}
                    onChange={(e) => setIssueForm({ ...issueForm, doctorName: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontSize: "0.75rem", fontWeight: "800", color: "#334155" }}>
                    {tx("نتيجة التوافق (Cross-Match)", "Cross-Match Result")}
                  </label>
                  <select
                    value={issueForm.crossMatchResult}
                    onChange={(e) => setIssueForm({ ...issueForm, crossMatchResult: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  >
                    <option value="COMPATIBLE">{tx("متوافق 100% (Compatible)", "100% Compatible")}</option>
                    <option value="EMERGENCY_UNMATCHED">{tx("طوارئ إنقاذ حياة (Emergency Unmatched)", "Emergency Life-Saving Unmatched")}</option>
                  </select>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <input
                    placeholder={tx("ملاحظات / رقم الطلب", "Notes / Request No.")}
                    value={issueForm.notes}
                    onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
                    style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <input required placeholder={tx("اسم المريض / المستشفى *", "Patient / Hospital Name *")} value={issueForm.patientName} onChange={(e) => setIssueForm({ ...issueForm, patientName: e.target.value })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
                <input placeholder={tx("الرقم الطبي / القومي", "MRN / National ID")} value={issueForm.medicalRecordNo} onChange={(e) => setIssueForm({ ...issueForm, medicalRecordNo: e.target.value })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
                <input placeholder={tx("القسم / الجهة", "Department / Location")} value={issueForm.hospitalLocation} onChange={(e) => setIssueForm({ ...issueForm, hospitalLocation: e.target.value })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
                <select value={issueForm.financialAction} onChange={(e) => setIssueForm({ ...issueForm, financialAction: e.target.value })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                  <option value="CASH">{tx("نقدي (Cash)", "Cash")}</option>
                  <option value="CREDIT">{tx("آجل (Credit)", "Credit")}</option>
                  <option value="INSURANCE">{tx("تأمين صحي", "Insurance")}</option>
                  <option value="STATE_EXPENSE">{tx("نفقة دولة", "State Expense")}</option>
                  <option value="GOV_HOSPITAL">{tx("مستشفى حكومي", "Gov Hospital")}</option>
                  <option value="PRIVATE_HOSPITAL">{tx("مستشفى خاص", "Private Hospital")}</option>
                </select>
                <input type="number" min="0" placeholder={tx("السعر (ج.م)", "Price (EGP)")} value={issueForm.price} onChange={(e) => setIssueForm({ ...issueForm, price: Number(e.target.value) || 0 })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
                <input placeholder={tx("ملاحظات / رقم الطلب", "Notes / Request No.")} value={issueForm.notes} onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "14px" }}>
              <button type="button" onClick={() => setShowIssueModal(false)} style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff" }}>{tx("إلغاء", "Cancel")}</button>
              <button type="submit" disabled={loading} style={{ padding: "8px 18px", borderRadius: "8px", border: "none", background: "#be123c", color: "#ffffff", fontWeight: "800" }}>
                {loading ? tx("جاري الصرف...", "Issuing...") : tx("✅ تأكيد الصرف وطباعة الباركود", "✅ Confirm & Print Barcode")}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "shipping" && (
        <HospitalShippingTab units={units} onRefresh={refreshAll} />
      )}

      {activeTab === "disposal" && (
        <DisposalTab
          units={units}
          disposalLogs={disposalLogs}
          onOpenDiscardModal={(u: any) => {
            setSelectedUnitForDiscard(u);
            setShowDiscardModal(true);
          }}
        />
      )}

      {activeTab === "backup" && <BackupTab />}

      <DeveloperContactModal isOpen={showDevModal} onClose={() => setShowDevModal(false)} />
    </div>
  );
}
