"use client";

import { useState } from "react";
import { createPatientCase, updatePatientCase, deletePatientCase, updatePatientCaseStatus, confirmPatientCaseSample } from "@/actions/bloodBankActions";
import PatientCaseBarcodeModal from "../components/PatientCaseBarcodeModal";
import BloodComponentOrderModal from "../components/BloodComponentOrderModal";
import { encodeCode128B } from "@/lib/barcodeUtils";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export interface RequestedComponentItem {
  component: string;
  quantity: number;
}

export function parseRequestedItems(c: any): RequestedComponentItem[] {
  if (!c) return [{ component: "Packed Rbcs sagM", quantity: 1 }];

  // 1. Try parsing from notes JSON if it contains requestedItems
  if (c.notes) {
    try {
      if (typeof c.notes === "string" && c.notes.startsWith("{")) {
        const parsed = JSON.parse(c.notes);
        if (Array.isArray(parsed.requestedItems) && parsed.requestedItems.length > 0) {
          return parsed.requestedItems.map((it: any) => ({
            component: it.component || "Packed Rbcs sagM",
            quantity: Number(it.quantity) || 1,
          }));
        }
      }
    } catch {
      // ignore JSON parse error
    }
  }

  // 2. Try parsing from requestedComponent if it has " + " (e.g. "PRBCS SagM (1) + FFP (2)")
  if (c.requestedComponent && c.requestedComponent.includes("+")) {
    const parts = c.requestedComponent.split("+").map((p: string) => p.trim());
    const items = parts.map((part: string) => {
      const match = part.match(/^(.*?)(?:\s*\((\d+)\s*(?:كيس|أكياس|Bags?|Units?)?\))?$/i);
      if (match) {
        return {
          component: match[1].trim(),
          quantity: match[2] ? parseInt(match[2]) : 1,
        };
      }
      return { component: part, quantity: 1 };
    });
    if (items.length > 0) return items;
  }

  // 3. Fallback to single component
  return [
    {
      component: c.requestedComponent || "Packed Rbcs sagM",
      quantity: Number(c.requestedUnits) || 1,
    },
  ];
}

export interface MotherBabyInfo {
  orderType: "MOTHER_BABY";
  motherName: string;
  motherNationalId?: string;
  motherBloodGroup: string;
}

export function parseMotherBabyData(c: any): MotherBabyInfo | null {
  if (!c?.notes || typeof c.notes !== "string" || !c.notes.trim().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(c.notes);
    if (parsed?.orderType === "MOTHER_BABY" && parsed?.motherName) {
      return {
        orderType: "MOTHER_BABY",
        motherName: parsed.motherName,
        motherNationalId: parsed.motherNationalId || "",
        motherBloodGroup: parsed.motherBloodGroup || "PENDING",
      };
    }
  } catch {
    // ignore
  }
  return null;
}

interface RegistrationTabProps {
  session?: any;
  cases: any[];
  units: any[];
  onRefresh: () => Promise<void>;
  onStartCrossMatch?: (patientCase: any) => void;
  onDirectIssue?: (patientCase: any) => void;
  onOpenOrderInvoice?: (patientCase: any) => void;
  hideOrderFormButton?: boolean;
}

export default function RegistrationTab({
  session,
  cases,
  units,
  onRefresh,
  onStartCrossMatch,
  onDirectIssue,
  onOpenOrderInvoice,
  hideOrderFormButton = false,
}: RegistrationTabProps) {
  const { isEn, tx, formatComponent, translateText } = useBloodBankLanguage();
  // برنامج الدم المصغر (Lite) يعمل بدون تسجيل دخول، لذا يُعامَل المستخدم غير المسجّل كمدير
  // حتى يظهر زر تأكيد استلام العينة (مثل برنامج بنك الدم الكبير).
  const isDirector = Boolean(
    hideOrderFormButton ||
    !session?.authenticated ||
    session?.isDeveloper ||
    session?.isAdmin ||
    session?.role === "BLOOD_BANK_ADMIN" ||
    session?.permissions?.includes("*")
  );
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [filterComponent, setFilterComponent] = useState<string>("ALL");
  const [activeKpiFilter, setActiveKpiFilter] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);

  // Barcode and Scanner state
  const [selectedCaseForBarcode, setSelectedCaseForBarcode] = useState<any | null>(null);
  const [scannerInput, setScannerInput] = useState("");
  const [highlightedCaseId, setHighlightedCaseId] = useState<number | null>(null);

  // Blood Component Order Requisition Modal state
  const [showComponentOrderModal, setShowComponentOrderModal] = useState(false);
  const [selectedCaseForOrderModal, setSelectedCaseForOrderModal] = useState<any | null>(null);

  // Form state
  type RegistrationFormState = {
    patientName: string;
    medicalRecordNo: string;
    nationalId: string;
    phone: string;
    bloodGroup: string;
    requestedComponent: string;
    requestedUnits: number | string;
    requestedItems: RequestedComponentItem[];
    hospitalLocation: string;
    doctorName: string;
    financialAction: string;
    priority: string;
    notes: string;
    orderType: "STANDARD" | "MOTHER_BABY";
    motherName: string;
    motherNationalId: string;
    motherBloodGroup: string;
  };

  const getEmptyForm = (): RegistrationFormState => ({
    patientName: "",
    medicalRecordNo: "",
    nationalId: "",
    phone: "",
    bloodGroup: "O+",
    requestedComponent: "Packed Rbcs sagM",
    requestedUnits: 1,
    requestedItems: [{ component: "Packed Rbcs sagM", quantity: 1 }],
    hospitalLocation: isEn ? "Inpatient / OR" : "القسم الداخلي / العمليات",
    doctorName: "",
    financialAction: "CASH",
    priority: "NORMAL",
    notes: "",
    orderType: "STANDARD",
    motherName: "",
    motherNationalId: "",
    motherBloodGroup: "O+",
  });

  const [form, setForm] = useState<RegistrationFormState>(getEmptyForm);
  const [repeatSourceCase, setRepeatSourceCase] = useState<any | null>(null);

  const openNewRequestModal = () => {
    setRepeatSourceCase(null);
    setForm(getEmptyForm());
    setShowModal(true);
  };

  const openRepeatRequestModal = (c: any) => {
    const mb = parseMotherBabyData(c);
    setRepeatSourceCase(c);
    setForm({
      ...getEmptyForm(),
      patientName: c.patientName || "",
      medicalRecordNo: c.medicalRecordNo || "",
      nationalId: c.nationalId || "",
      phone: c.phone || "",
      bloodGroup: c.bloodGroup || "O+",
      orderType: mb ? "MOTHER_BABY" : "STANDARD",
      motherName: mb?.motherName || "",
      motherNationalId: mb?.motherNationalId || "",
      motherBloodGroup: mb?.motherBloodGroup || "O+",
    });
    setShowModal(true);
  };

  // حالة تعديل الحالة المسجلة
  const [editingCase, setEditingCase] = useState<any | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState<{
    id: number;
    patientName: string;
    medicalRecordNo: string;
    nationalId: string;
    phone: string;
    bloodGroup: string;
    requestedComponent: string;
    requestedUnits: number | string;
    requestedItems: RequestedComponentItem[];
    hospitalLocation: string;
    doctorName: string;
    financialAction: string;
    priority: string;
    status: any;
    notes: string;
  }>({
    id: 0,
    patientName: "",
    medicalRecordNo: "",
    nationalId: "",
    phone: "",
    bloodGroup: "O+",
    requestedComponent: "Packed Rbcs sagM",
    requestedUnits: 1,
    requestedItems: [{ component: "Packed Rbcs sagM", quantity: 1 }],
    hospitalLocation: isEn ? "Inpatient / OR" : "القسم الداخلي / العمليات",
    doctorName: "",
    financialAction: "CASH",
    priority: "NORMAL",
    status: "PENDING" as any,
    notes: "",
  });

  const openEditModal = (c: any) => {
    const items = parseRequestedItems(c);
    setEditingCase(c);
    setEditForm({
      id: c.id,
      patientName: c.patientName || "",
      medicalRecordNo: c.medicalRecordNo || "",
      nationalId: c.nationalId || "",
      phone: c.phone || "",
      bloodGroup: c.bloodGroup || "PENDING",
      requestedComponent: c.requestedComponent || "Packed Rbcs sagM",
      requestedUnits: c.requestedUnits || 1,
      requestedItems: items.length > 0 ? items : [{ component: c.requestedComponent || "Packed Rbcs sagM", quantity: c.requestedUnits || 1 }],
      hospitalLocation: c.hospitalLocation || (isEn ? "Inpatient / OR" : "القسم الداخلي / العمليات"),
      doctorName: c.doctorName || "",
      financialAction: c.financialAction || "CASH",
      priority: c.priority || "NORMAL",
      status: c.status || "PENDING",
      notes: c.notes || "",
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.patientName.trim()) {
      alert(tx("يرجى إدخال اسم المريض", "Please enter patient name"));
      return;
    }
    setLoading(true);
    try {
      const validItems = editForm.requestedItems.filter((it) => it.component.trim());
      const finalItems = validItems.length > 0 ? validItems : [{ component: editForm.requestedComponent || "Packed Rbcs sagM", quantity: 1 }];
      const totalUnits = finalItems.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
      const componentSummary = finalItems.length === 1
        ? finalItems[0].component
        : finalItems.map((it) => `${it.component} (${it.quantity})`).join(" + ");

      // دمج requestedItems داخل notes للحفاظ على البنية وتوافق البيانات
      let notesData: any = {};
      if (editForm.notes && editForm.notes.trim().startsWith("{")) {
        try {
          notesData = JSON.parse(editForm.notes);
        } catch {
          notesData = { remarks: editForm.notes };
        }
      } else if (editForm.notes && editForm.notes.trim()) {
        notesData = { remarks: editForm.notes };
      }
      notesData.requestedItems = finalItems;

      const res = await updatePatientCase(editForm.id, {
        ...editForm,
        requestedComponent: componentSummary,
        requestedUnits: totalUnits,
        notes: JSON.stringify(notesData),
      });
      if (res.success) {
        setShowEditModal(false);
        await onRefresh();
      } else {
        alert(res.error || tx("فشل تعديل بيانات الحالة", "Failed to update case data"));
      }
    } catch {
      alert(tx("حدث خطأ أثناء تعديل بيانات الحالة", "An error occurred while updating case data"));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCase = async (c: any) => {
    if (!confirm(isEn ? `Are you sure you want to permanently delete case (${c.caseNumber}) for patient (${c.patientName})?` : `هل أنت متأكد من حذف طلب / حالة المريض (${c.patientName}) كود (${c.caseNumber}) نهائياً؟`)) return;
    setLoading(true);
    try {
      const res = await deletePatientCase(c.id);
      if (res.success) {
        await onRefresh();
      } else {
        alert(res.error || tx("فشل حذف الحالة", "Failed to delete case"));
      }
    } catch {
      alert(tx("حدث خطأ أثناء حذف الحالة", "An error occurred while deleting case"));
    } finally {
      setLoading(false);
    }
  };

  const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "PENDING"];
  const componentsList = [
    { id: "Packed Rbcs sagM", name: isEn ? "Packed RBCs" : "كرات دم حمراء (Packed RBCs)", needsXm: true },
    { id: "Packed Rbcs cpda", name: isEn ? "Packed RBCs CPDA" : "كرات دم حمراء (Packed RBCs CPDA)", needsXm: true },
    { id: "Packed Rbcs filter", name: isEn ? "Filtered RBCs" : "كرات دم حمراء مفلترة (Filtered RBCs)", needsXm: true },
    { id: "Packed Rbcs irradiated", name: isEn ? "Irradiated RBCs" : "كرات دم حمراء مشععة (Irradiated RBCs)", needsXm: true },
    { id: "FFP", name: isEn ? "Fresh Frozen Plasma (FFP)" : "بلازما طازجة مجمدة (FFP)", needsXm: false },
    { id: "FP", name: isEn ? "Frozen Plasma (FP)" : "بلازما عادية (FP)", needsXm: false },
    { id: "Platelets", name: isEn ? "Platelets" : "صفائح دموية (Platelets)", needsXm: false },
    { id: "CRYO", name: isEn ? "Cryoprecipitate (CRYO)" : "كرايو (Cryoprecipitate)", needsXm: false },
    { id: "CSP", name: isEn ? "Cryo-Poor Plasma (CSP)" : "بلازما مروقة (CSP)", needsXm: false },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientName.trim()) {
      alert(tx("يرجى إدخال اسم المريض", "Please enter patient name"));
      return;
    }

    setLoading(true);
    try {
      const validItems = form.requestedItems.filter((it) => it.component.trim());
      const finalItems = validItems.length > 0 ? validItems : [{ component: form.requestedComponent || "Packed Rbcs sagM", quantity: 1 }];
      const totalUnits = finalItems.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
      const componentSummary = finalItems.length === 1
        ? finalItems[0].component
        : finalItems.map((it) => `${it.component} (${it.quantity})`).join(" + ");

      let notesData: any = {};
      if (form.notes && form.notes.trim().startsWith("{")) {
        try {
          notesData = JSON.parse(form.notes);
        } catch {
          notesData = { remarks: form.notes };
        }
      } else if (form.notes && form.notes.trim()) {
        notesData = { remarks: form.notes };
      }
      notesData.requestedItems = finalItems;
      if (form.orderType === "MOTHER_BABY") {
        if (!form.motherName.trim()) {
          alert(tx("يرجى إدخال اسم الأم بالكامل لطلب الأم والطفل", "Please enter Mother's full name for Mother & Baby order"));
          setLoading(false);
          return;
        }
        notesData.orderType = "MOTHER_BABY";
        notesData.motherName = form.motherName.trim();
        notesData.motherNationalId = form.motherNationalId.trim();
        notesData.motherBloodGroup = form.motherBloodGroup;
      }

      const res = await createPatientCase({
        ...form,
        requestedComponent: componentSummary,
        requestedUnits: totalUnits,
        notes: JSON.stringify(notesData),
      });
      if (res.success && res.data) {
        setShowModal(false);
        setRepeatSourceCase(null);
        // فتح شاشة طباعة الباركود فوراً للأنبوبة والريكويست
        setSelectedCaseForBarcode(res.data);
        setForm(getEmptyForm());
        await onRefresh();
      } else {
        alert(res.error || tx("حدث خطأ أثناء حفظ الحالة", "An error occurred while saving case"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleScannerChange = (val: string) => {
    setScannerInput(val);
    const clean = val.replace(/\*/g, "").trim().toLowerCase();
    if (!clean) {
      setHighlightedCaseId(null);
      return;
    }
    const match = cases.find(
      (c) =>
        (c.caseNumber || "").toLowerCase() === clean ||
        (c.caseNumber || "").toLowerCase().includes(clean)
    );
    if (match) {
      setHighlightedCaseId(match.id);
    }
  };

  const handleScannerSubmit = () => {
    const clean = scannerInput.replace(/\*/g, "").trim().toLowerCase();
    if (!clean) return;
    const match = cases.find(
      (c) =>
        (c.caseNumber || "").toLowerCase() === clean ||
        (c.caseNumber || "").toLowerCase().includes(clean)
    );
    if (match) {
      setHighlightedCaseId(match.id);
    } else {
      alert(isEn ? `No order found with barcode: ${scannerInput}` : `لم يتم العثور على طلب بالباركود: ${scannerInput}`);
    }
  };

  const filteredCases = cases.filter((c) => {
    // KPI card filter (overrides filterStatus when active)
    if (activeKpiFilter) {
      if (activeKpiFilter === "PENDING" && c.status !== "PENDING") return false;
      if (activeKpiFilter === "IN_PROGRESS" && c.status !== "IN_PROGRESS") return false;
      if (activeKpiFilter === "COMPLETED" && c.status !== "COMPLETED") return false;
      if (activeKpiFilter === "UNCONFIRMED" && c.sampleConfirmed !== false) return false;
    } else {
      if (filterStatus === "UNCONFIRMED") {
        if (c.sampleConfirmed !== false) return false;
      } else if (filterStatus !== "ALL" && c.status !== filterStatus) return false;
    }
    if (filterComponent !== "ALL" && c.requestedComponent !== filterComponent) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const pName = (c.patientName || "").toLowerCase();
      const mrn = (c.medicalRecordNo || "").toLowerCase();
      const nid = (c.nationalId || "").toLowerCase();
      const ph = (c.phone || "").toLowerCase();
      const cNum = (c.caseNumber || "").toLowerCase();
      return pName.includes(q) || mrn.includes(q) || nid.includes(q) || ph.includes(q) || cNum.includes(q);
    }
    return true;
  });

  const toggleKpiFilter = (key: string) => {
    setActiveKpiFilter(prev => (prev === key ? null : key));
    setFilterStatus("ALL"); // reset manual filter when KPI card clicked
  };

  const pendingCount = cases.filter((c) => c.status === "PENDING").length;
  const inProgressCount = cases.filter((c) => c.status === "IN_PROGRESS").length;
  const readyForIssueCount = cases.filter((c) => c.status === "READY_FOR_ISSUE").length;
  const completedCount = cases.filter((c) => c.status === "COMPLETED").length;
  const unconfirmedCount = cases.filter((c) => c.sampleConfirmed === false).length;

  const handleConfirmSample = async (caseId: number) => {
    setLoading(true);
    try {
      const res = await confirmPatientCaseSample(caseId);
      if (res.success) {
        await onRefresh();
      } else {
        alert(res.error || tx("تعذر تأكيد استلام العينة", "Failed to confirm sample receipt"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {/* Top Banner */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "10px",
          padding: "8px 14px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 4px rgba(0,0,0,0.02)",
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
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.15rem",
              boxShadow: "0 3px 10px rgba(2, 132, 199, 0.25)",
            }}
          >
            📋
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("نظام تسجيل واستقبال الحالات (Patient Cases Registration)", "Patient Cases Registration System")}
            </h2>
            <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.72rem", fontWeight: "600" }}>
              {tx(
                "بوابة دخول الحالات وحجز طلبات أكياس الدم والمشتقات، وربطها التلقائي مع قسم التوافق وقسم الصرف",
                "Entry gateway for patient registration, blood requisition, compatibility testing, and dispensing"
              )}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          {!hideOrderFormButton && (
          <button
            onClick={() => {
              setSelectedCaseForOrderModal(null);
              setShowComponentOrderModal(true);
            }}
            style={{
              background: "linear-gradient(135deg, #e11d48 0%, #be123c 100%)",
              border: "none",
              color: "#ffffff",
              padding: "6px 14px",
              borderRadius: "6px",
              fontWeight: "900",
              fontSize: "0.80rem",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(225, 29, 72, 0.25)",
            }}
          >
            <span style={{ fontSize: "0.95rem" }}>🩸</span>
            <span>{tx("استمارة طلب دم معتمدة", "Requisition Form")}</span>
          </button>
          )}

          <button
            onClick={openNewRequestModal}
            style={{
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#334155",
              padding: "6px 12px",
              borderRadius: "6px",
              fontWeight: "800",
              fontSize: "0.78rem",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            <span style={{ fontSize: "0.9rem" }}>➕</span>
            <span>{tx("تسجيل سريع", "Quick Register")}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards — clickable to filter the table below */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px" }}>
        {/* Total — not filterable, just informational */}
        <div style={{ background: "#ffffff", borderRadius: "10px", padding: "8px 12px", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: "700" }}>{tx("إجمالي الطلبات المسجلة", "Total Registered Requests")}</span>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#0f172a", marginTop: "2px" }}>
            {cases.length} <span style={{ fontSize: "0.74rem", color: "#64748b" }}>{tx("حالة", "Cases")}</span>
          </div>
        </div>

        <button
          onClick={() => toggleKpiFilter("PENDING")}
          style={{
            background: activeKpiFilter === "PENDING" ? "#fff7ed" : "#ffffff",
            borderRadius: "10px", padding: "8px 12px",
            border: activeKpiFilter === "PENDING" ? "2px solid #ea580c" : "1px solid #fed7aa",
            cursor: "pointer", textAlign: "right", outline: "none",
            boxShadow: activeKpiFilter === "PENDING" ? "0 0 0 3px rgba(234,88,12,0.15)" : "none",
            transition: "all 0.15s",
          }}
        >
          <span style={{ fontSize: "0.72rem", color: "#9a3412", fontWeight: "700" }}>{tx("⏳ بانتظار التوافق والصرف", "⏳ Pending Match & Issue")}</span>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#ea580c", marginTop: "2px" }}>
            {pendingCount} <span style={{ fontSize: "0.74rem", color: "#c2410c" }}>{tx("حالة", "Cases")}</span>
          </div>
        </button>

        <button
          onClick={() => toggleKpiFilter("IN_PROGRESS")}
          style={{
            background: activeKpiFilter === "IN_PROGRESS" ? "#eef2ff" : "#ffffff",
            borderRadius: "10px", padding: "8px 12px",
            border: activeKpiFilter === "IN_PROGRESS" ? "2px solid #4338ca" : "1px solid #c7d2fe",
            cursor: "pointer", textAlign: "right", outline: "none",
            boxShadow: activeKpiFilter === "IN_PROGRESS" ? "0 0 0 3px rgba(67,56,202,0.15)" : "none",
            transition: "all 0.15s",
          }}
        >
          <span style={{ fontSize: "0.72rem", color: "#3730a3", fontWeight: "700" }}>{tx("🔬 قيد اختبار التوافق", "🔬 Testing In Progress")}</span>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#4338ca", marginTop: "2px" }}>
            {inProgressCount} <span style={{ fontSize: "0.74rem", color: "#4f46e5" }}>{tx("حالة", "Cases")}</span>
          </div>
        </button>

        <button
          onClick={() => toggleKpiFilter("COMPLETED")}
          style={{
            background: activeKpiFilter === "COMPLETED" ? "#f0fdf4" : "#ffffff",
            borderRadius: "10px", padding: "8px 12px",
            border: activeKpiFilter === "COMPLETED" ? "2px solid #15803d" : "1px solid #bbf7d0",
            cursor: "pointer", textAlign: "right", outline: "none",
            boxShadow: activeKpiFilter === "COMPLETED" ? "0 0 0 3px rgba(21,128,61,0.15)" : "none",
            transition: "all 0.15s",
          }}
        >
          <span style={{ fontSize: "0.72rem", color: "#166534", fontWeight: "700" }}>{tx("✅ تم الصرف بنجاح", "✅ Successfully Dispensed")}</span>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#15803d", marginTop: "2px" }}>
            {completedCount} <span style={{ fontSize: "0.74rem", color: "#16a34a" }}>{tx("حالة", "Cases")}</span>
          </div>
        </button>

        {unconfirmedCount > 0 && (
          <button
            onClick={() => toggleKpiFilter("UNCONFIRMED")}
            style={{
              background: activeKpiFilter === "UNCONFIRMED" ? "#fff1f2" : "#ffffff",
              borderRadius: "10px", padding: "8px 12px",
              border: activeKpiFilter === "UNCONFIRMED" ? "2px solid #dc2626" : "1px solid #fca5a5",
              cursor: "pointer", textAlign: "right", outline: "none",
              boxShadow: activeKpiFilter === "UNCONFIRMED" ? "0 0 0 3px rgba(220,38,38,0.15)" : "none",
              transition: "all 0.15s",
            }}
          >
            <span style={{ fontSize: "0.72rem", color: "#b91c1c", fontWeight: "700" }}>{tx("🧪 بانتظار تأكيد العينة", "🧪 Pending Sample Confirm")}</span>
            <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#dc2626", marginTop: "2px" }}>
              {unconfirmedCount} <span style={{ fontSize: "0.74rem", color: "#dc2626" }}>{tx("حالة", "Cases")}</span>
            </div>
          </button>
        )}
      </div>

      {/* Main Table Card */}
      <div style={{ background: "#ffffff", borderRadius: "10px", border: "1px solid #e2e8f0", padding: "8px 10px", boxShadow: "0 1px 4px rgba(0,0,0,0.02)" }}>
        {/* Filters */}
        <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
            {/* KPI active filter badge */}
            {activeKpiFilter && (
              <button
                onClick={() => setActiveKpiFilter(null)}
                style={{
                  padding: "4px 10px", borderRadius: "6px",
                  border: "1.5px solid #0ea5e9", fontWeight: "800", fontSize: "0.76rem",
                  cursor: "pointer", background: "#e0f2fe", color: "#0369a1",
                  display: "flex", alignItems: "center", gap: "4px",
                }}
              >
                🎯 {activeKpiFilter === "PENDING" ? tx("بانتظار الصرف", "Pending") : activeKpiFilter === "IN_PROGRESS" ? tx("قيد التوافق", "In Progress") : activeKpiFilter === "COMPLETED" ? tx("تم الصرف", "Completed") : tx("بانتظار تأكيد العينة", "Unconfirmed")}
                <span style={{ fontSize: "0.9rem" }}>✕</span>
              </button>
            )}
            <button
              onClick={() => { setFilterStatus("ALL"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontWeight: "700",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "ALL" ? "#0f172a" : "#f1f5f9",
                color: filterStatus === "ALL" ? "#ffffff" : "#475569",
              }}
            >
              {tx("الكل", "All")} ({cases.length})
            </button>
            <button
              onClick={() => { setFilterStatus("PENDING"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontWeight: "700",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "PENDING" ? "#ea580c" : "#f1f5f9",
                color: filterStatus === "PENDING" ? "#ffffff" : "#ea580c",
              }}
            >
              {tx("⏳ بانتظار الصرف", "⏳ Pending")} ({pendingCount})
            </button>
            <button
              onClick={() => { setFilterStatus("UNCONFIRMED"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: unconfirmedCount > 0 ? "1px solid #fca5a5" : "none",
                fontWeight: "800",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "UNCONFIRMED" ? "#dc2626" : "#fef2f2",
                color: filterStatus === "UNCONFIRMED" ? "#ffffff" : "#dc2626",
              }}
            >
              {tx("🧪 بانتظار تأكيد العينة", "🧪 Pending Sample Confirm")} ({unconfirmedCount})
            </button>
            <button
              onClick={() => { setFilterStatus("IN_PROGRESS"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontWeight: "700",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "IN_PROGRESS" ? "#4338ca" : "#f1f5f9",
                color: filterStatus === "IN_PROGRESS" ? "#ffffff" : "#4338ca",
              }}
            >
              {tx("🔬 قيد التوافق", "🔬 In Cross-Match")} ({inProgressCount})
            </button>
            <button
              onClick={() => { setFilterStatus("READY_FOR_ISSUE"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontWeight: "700",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "READY_FOR_ISSUE" ? "#0284c7" : "#f0f9ff",
                color: filterStatus === "READY_FOR_ISSUE" ? "#ffffff" : "#0369a1",
              }}
            >
              {tx("📤 قيد الصرف", "📤 Ready for Issue")} ({readyForIssueCount})
            </button>
            <button
              onClick={() => { setFilterStatus("COMPLETED"); setActiveKpiFilter(null); }}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontWeight: "700",
                fontSize: "0.76rem",
                cursor: "pointer",
                background: filterStatus === "COMPLETED" ? "#15803d" : "#f1f5f9",
                color: filterStatus === "COMPLETED" ? "#ffffff" : "#15803d",
              }}
            >
              {tx("✓ تم الصرف", "✓ Dispensed")} ({completedCount})
            </button>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", flex: 1, justifyContent: "flex-end" }}>
            {/* Barcode Scanner Box */}
            <div
              style={{
                background: "#f0f9ff",
                border: "1.5px solid #0284c7",
                borderRadius: "8px",
                padding: "4px 10px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                minWidth: "220px",
                maxWidth: "320px",
                flex: "1 1 auto",
                boxShadow: "0 1px 4px rgba(2, 132, 199, 0.12)",
              }}
            >
              <span style={{ fontSize: "1rem" }}>📷</span>
              <input
                type="text"
                placeholder={tx("مسح باركود الأنبوبة (Scanner)...", "Scan tube barcode (Scanner)...")}
                value={scannerInput}
                onChange={(e) => handleScannerChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleScannerSubmit();
                }}
                style={{
                  border: "none",
                  background: "transparent",
                  outline: "none",
                  width: "100%",
                  fontSize: "0.78rem",
                  fontWeight: "700",
                  color: "#0369a1",
                }}
              />
              {scannerInput && (
                <button
                  type="button"
                  onClick={() => {
                    setScannerInput("");
                    setHighlightedCaseId(null);
                  }}
                  style={{
                    background: "#bae6fd",
                    border: "none",
                    borderRadius: "50%",
                    width: "20px",
                    height: "20px",
                    cursor: "pointer",
                    color: "#0369a1",
                    fontWeight: "bold",
                    fontSize: "0.72rem",
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            <div style={{ minWidth: "220px" }}>
              <input
                type="text"
                placeholder={tx("🔍 بحث بالاسم، الرقم الطبي...", "🔍 Search by name, MRN, phone...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
        </div>

        {/* Highlighted Case Banner when Scanned */}
        {(() => {
          const highlightedCase = cases.find((c) => c.id === highlightedCaseId);
          if (!highlightedCase) return null;

          return (
            <div
              style={{
                background: "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)",
                border: "2px solid #10b981",
                borderRadius: "12px",
                padding: "12px 18px",
                marginBottom: "16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                boxShadow: "0 4px 14px rgba(16, 185, 129, 0.2)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "1.6rem" }}>🎯</span>
                <div>
                  <div style={{ fontWeight: "900", color: "#065f46", fontSize: "1rem" }}>
                    {tx("تم التعرف على طلب المريض:", "Patient Request Identified:")} {highlightedCase.patientName} ({tx("كود:", "Code:")} {highlightedCase.caseNumber})
                  </div>
                  <div style={{ color: "#047857", fontSize: "0.78rem", marginTop: "2px", fontWeight: "700" }}>
                    {tx("الفصيلة:", "Group:")} {highlightedCase.bloodGroup || tx("غير محدد", "Undetected")} &bull; {tx("المشتق:", "Component:")} {formatComponent(highlightedCase.requestedComponent)} ({highlightedCase.requestedUnits} {tx("كيس", "Bags")}) &bull; {tx("المكان:", "Location:")} {highlightedCase.hospitalLocation}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => openEditModal(highlightedCase)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #10b981",
                    color: "#065f46",
                    padding: "7px 14px",
                    borderRadius: "8px",
                    fontWeight: "800",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("✏️ تعديل بيانات الطلب", "✏️ Edit Request")}
                </button>

                {highlightedCase.sampleConfirmed === false && isDirector && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleConfirmSample(highlightedCase.id)}
                    style={{
                      background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
                      color: "#ffffff",
                      border: "none",
                      padding: "7px 14px",
                      borderRadius: "8px",
                      fontWeight: "800",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      boxShadow: "0 2px 6px rgba(217, 119, 6, 0.25)",
                    }}
                  >
                    {tx("✅ تأكيد استلام العينة (المدير)", "✅ Confirm Sample Receipt")}
                  </button>
                )}

                {highlightedCase.sampleConfirmed === false ? (
                  <span style={{ background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", padding: "6px 12px", borderRadius: "8px", fontWeight: "800", fontSize: "0.78rem" }}>
                    ⏳ {tx("بانتظار تأكيد مدير بنك الدم لاستلام العينة", "Awaiting Director Sample Receipt Confirmation")}
                  </span>
                ) : highlightedCase.requestedComponent?.toLowerCase().includes("rbc") ? (
                  <button
                    type="button"
                    onClick={() => onStartCrossMatch && onStartCrossMatch(highlightedCase)}
                    style={{
                      background: "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
                      color: "#ffffff",
                      border: "none",
                      padding: "7px 14px",
                      borderRadius: "8px",
                      fontWeight: "800",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      boxShadow: "0 2px 6px rgba(67, 56, 202, 0.25)",
                    }}
                  >
                    {tx("🔬 بدء التوافق المجهري", "🔬 Start Cross-Match")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDirectIssue && onDirectIssue(highlightedCase)}
                    style={{
                      background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                      color: "#ffffff",
                      border: "none",
                      padding: "7px 14px",
                      borderRadius: "8px",
                      fontWeight: "800",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                    }}
                  >
                    {tx("⚡ صرف مباشر فوري", "⚡ Immediate Direct Dispense")}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedCaseForBarcode(highlightedCase)}
                  style={{
                    background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                    color: "#ffffff",
                    border: "none",
                    padding: "7px 14px",
                    borderRadius: "8px",
                    fontWeight: "800",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {tx("🏷️ طباعة الباركود", "🏷️ Print Barcode")}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Table */}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.74rem" }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569", fontSize: "0.73rem" }}>
                <th style={{ padding: "4px 8px" }}>{tx("كود الطلب والباركود", "Order Code & Barcode")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("اسم المريض", "Patient Name")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("الرقم الطبي / القومي", "MRN / National ID")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("فصيلة المريض", "Blood Group")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("المشتق والكمية المطلوبة", "Component & Quantity")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("القسم / الطبيب", "Ward / Doctor")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("المعاملة المالية", "Financial Plan")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("حالة الطلب", "Order Status")}</th>
                <th style={{ padding: "4px 8px", textAlign: "center" }}>{tx("الإجراء التنفيذي", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>
                    {tx("لا توجد حالات مسجلة تطابق البحث أو الفلتر المحدد", "No registered patient cases match the search or filter")}
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const isRbc = (c.requestedComponent || "").toLowerCase().includes("rbc");
                  const isCompleted = c.status === "COMPLETED";

                  const finColor = {
                    CASH: { bg: "#ecfdf5", text: "#065f46", label: isEn ? "Cash" : "نقدي (Cash)" },
                    INSURANCE: { bg: "#eff6ff", text: "#1e40af", label: isEn ? "Health Insurance" : "تأمين صحي" },
                    STATE_EXPENSE: { bg: "#fdf4ff", text: "#86198f", label: isEn ? "State Expense" : "نفقة الدولة" },
                    CREDIT: { bg: "#fefce8", text: "#854d0e", label: isEn ? "Credit" : "آجل" },
                  }[c.financialAction as "CASH" | "INSURANCE" | "STATE_EXPENSE" | "CREDIT"] || {
                    bg: "#f1f5f9",
                    text: "#334155",
                    label: c.financialAction,
                  };

                  const isHighlighted = c.id === highlightedCaseId;

                  return (
                    <tr
                      key={c.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        background: isHighlighted ? "#f0fdf4" : undefined,
                        outline: isHighlighted ? "2px solid #10b981" : undefined,
                        transition: "all 0.2s ease",
                      }}
                    >
                      <td style={{ padding: "4px 6px" }}>
                        <div style={{ fontWeight: "900", color: "#0284c7", fontFamily: "monospace", fontSize: "0.80rem" }}>
                          {c.caseNumber}
                        </div>

                        {/* Vector Barcode Preview */}
                        {(() => {
                          const bc = encodeCode128B(c.caseNumber || "REQ-0000");
                          return (
                            <div style={{ margin: "2px 0" }}>
                              <svg viewBox={`0 0 ${bc.totalWidth} 16`} style={{ width: "80px", height: "13px", display: "block" }} preserveAspectRatio="none">
                                {bc.bars.map((bar, i) => (
                                  <rect key={i} x={bar.x} y={0} width={bar.w} height={16} fill="#0f172a" />
                                ))}
                              </svg>
                            </div>
                          );
                        })()}

                        <button
                          type="button"
                          onClick={() => setSelectedCaseForBarcode(c)}
                          style={{
                            background: "#eff6ff",
                            border: "1px solid #93c5fd",
                            color: "#1d4ed8",
                            padding: "2px 5px",
                            borderRadius: "4px",
                            fontSize: "0.68rem",
                            fontWeight: "800",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                          }}
                          title={tx("طباعة ملصق الباركود للأنبوبة وورقة الريكويست", "Print barcode sticker for tube and request")}
                        >
                          <span>🏷️</span>
                          <span>{tx("باركود الأنبوبة", "Tube Barcode")}</span>
                        </button>
                      </td>

                      <td style={{ padding: "4px 6px", fontWeight: "800", color: "#0f172a" }}>
                        <div style={{ fontSize: "0.78rem" }}>{c.patientName}</div>
                        {(() => {
                          const mb = parseMotherBabyData(c);
                          if (!mb) return null;
                          return (
                            <div style={{ marginTop: "2px", display: "inline-flex", alignItems: "center", gap: "4px", background: "#fdf2f8", color: "#9d174d", border: "1px solid #fbcfe8", borderRadius: "5px", padding: "1px 6px", fontSize: "0.66rem", fontWeight: "800" }}>
                              <span>🤱 {tx("أم وطفل", "Mother & Baby")}:</span>
                              <span>{mb.motherName} ({mb.motherBloodGroup})</span>
                            </div>
                          );
                        })()}
                        {c.phone && <div style={{ fontSize: "0.68rem", color: "#64748b" }}>📞 {c.phone}</div>}
                      </td>

                      <td style={{ padding: "4px 6px", color: "#475569" }}>
                        <div style={{ fontWeight: "700", fontSize: "0.72rem" }}>{tx("طبي:", "MRN:")} {c.medicalRecordNo || "—"}</div>
                        {c.nationalId && <div style={{ fontSize: "0.68rem", color: "#64748b" }}>{tx("قومي:", "NID:")} {c.nationalId}</div>}
                      </td>

                      <td style={{ padding: "4px 6px" }}>
                        <span style={{ fontWeight: "900", color: "#be123c", fontSize: "0.85rem" }}>
                          {c.bloodGroup || tx("غير محدد", "Undetected")}
                        </span>
                      </td>

                      <td style={{ padding: "4px 6px" }}>
                        {(() => {
                          const items = parseRequestedItems(c);
                          if (items.length > 1) {
                            return (
                              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                {items.map((it, idx) => (
                                  <span
                                    key={idx}
                                    style={{
                                      display: "inline-block",
                                      background: it.component.toLowerCase().includes("plasma") || it.component.toLowerCase().includes("ffp") ? "#ecfdf5" : (it.component.toLowerCase().includes("plt") || it.component.toLowerCase().includes("platelet") ? "#fffbeb" : "#fef2f2"),
                                      color: it.component.toLowerCase().includes("plasma") || it.component.toLowerCase().includes("ffp") ? "#047857" : (it.component.toLowerCase().includes("plt") || it.component.toLowerCase().includes("platelet") ? "#b45309" : "#b91c1c"),
                                      border: "1px solid #cbd5e1",
                                      padding: "1px 5px",
                                      borderRadius: "4px",
                                      fontWeight: "800",
                                      fontSize: "0.72rem",
                                    }}
                                  >
                                    🩸 {formatComponent(it.component)} ({it.quantity})
                                  </span>
                                ))}
                              </div>
                            );
                          }
                          return (
                            <>
                              <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "0.74rem" }}>{formatComponent(c.requestedComponent)}</div>
                              <span style={{ fontSize: "0.68rem", color: "#2563eb", background: "#dbeafe", padding: "1px 5px", borderRadius: "3px", fontWeight: "800" }}>
                                {tx("الكمية:", "Qty:")} {c.requestedUnits} {c.requestedUnits > 1 ? tx("أكياس", "Units") : tx("كيس", "Unit")}
                              </span>
                            </>
                          );
                        })()}
                      </td>

                      <td style={{ padding: "4px 6px", color: "#334155" }}>
                        <div style={{ fontSize: "0.72rem" }}>{c.hospitalLocation}</div>
                        {c.doctorName && <small style={{ color: "#64748b", fontSize: "0.68rem" }}>{tx("د.", "Dr.")} {c.doctorName}</small>}
                      </td>

                      <td style={{ padding: "4px 6px" }}>
                        <span style={{ background: finColor.bg, color: finColor.text, padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.68rem" }}>
                          {finColor.label}
                        </span>
                      </td>

                      <td style={{ padding: "4px 6px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px", alignItems: "flex-start" }}>
                          {isCompleted ? (
                            <span style={{ background: "#ecfdf5", color: "#15803d", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.70rem" }}>
                              ✓ {tx("تم الصرف", "Dispensed")} ({c.assignedBags || tx("مكتمل", "Completed")})
                            </span>
                          ) : c.status === "READY_FOR_ISSUE" ? (
                            <span style={{ background: "#e0f2fe", color: "#0369a1", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.70rem" }}>
                              {tx("📤 قيد الصرف", "📤 Ready for Issue")}
                              {c.assignedBags ? ` (${c.assignedBags})` : ""}
                            </span>
                          ) : c.status === "IN_PROGRESS" ? (
                            <span style={{ background: "#ede9fe", color: "#6d28d9", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.70rem" }}>
                              {tx("🔬 قيد التوافق", "🔬 In Cross-Match")}
                            </span>
                          ) : (
                            <span style={{ background: "#ffedd5", color: "#c2410c", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.70rem" }}>
                              ⏳ {tx("بانتظار التنفيذ", "Pending")}
                              {c.assignedBags ? ` (${c.assignedBags})` : ""}
                            </span>
                          )}
                          {c.sampleConfirmed === false ? (
                            <span style={{ background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", padding: "1px 5px", borderRadius: "4px", fontWeight: "800", fontSize: "0.64rem" }}>
                              🧪 {tx("لم يُؤكد استلام العينة", "Sample Unconfirmed")}
                            </span>
                          ) : (
                            <span style={{ background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "1px 5px", borderRadius: "4px", fontWeight: "700", fontSize: "0.64rem" }}>
                              ✅ {tx("العينة مستلمة", "Sample Received")}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: "4px 6px", textAlign: "center" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap", justifyContent: "center" }}>
                          {c.sampleConfirmed === false && isDirector && (
                            <button
                              onClick={() => handleConfirmSample(c.id)}
                              disabled={loading}
                              style={{
                                background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
                                color: "#ffffff",
                                border: "none",
                                padding: "3px 8px",
                                borderRadius: "5px",
                                fontSize: "0.70rem",
                                fontWeight: "800",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "3px",
                              }}
                              title={tx("تأكيد مدير بنك الدم على استلام العينة الفعلية", "Director confirmation of physical sample receipt")}
                            >
                              <span>✅</span>
                              <span>{tx("تأكيد العينة", "Confirm Sample")}</span>
                            </button>
                          )}
                          {!isCompleted ? (
                            c.sampleConfirmed === false ? (
                              <span
                                style={{
                                  background: "#f1f5f9",
                                  color: "#64748b",
                                  padding: "3px 7px",
                                  borderRadius: "5px",
                                  fontSize: "0.68rem",
                                  fontWeight: "700",
                                  border: "1px dashed #cbd5e1",
                                }}
                                title={tx("لا يمكن البدء قبل تأكيد مدير بنك الدم لاستلام العينة", "Cannot proceed until Director confirms sample receipt")}
                              >
                                🔒 {tx("بانتظار المدير", "Needs Director")}
                              </span>
                            ) : isRbc ? (
                              <button
                                onClick={() => onStartCrossMatch && onStartCrossMatch(c)}
                                style={{
                                  background: "linear-gradient(135deg, #4338ca 0%, #3730a3 100%)",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "3px 8px",
                                  borderRadius: "5px",
                                  fontSize: "0.72rem",
                                  fontWeight: "800",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  boxShadow: "0 1px 3px rgba(67, 56, 202, 0.2)",
                                }}
                                title={tx("المرحلة الأولى: إجراء التوافق المجهري وطباعة باركود التوافق المؤقت", "Stage 1: Perform microscopic cross-match and print temporary barcode")}
                              >
                                <span>🔬</span>
                                <span>{tx("بدء التوافق", "Cross-Match")}</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => onDirectIssue && onDirectIssue(c)}
                                style={{
                                  background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "3px 8px",
                                  borderRadius: "5px",
                                  fontSize: "0.72rem",
                                  fontWeight: "800",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  boxShadow: "0 1px 3px rgba(5, 150, 105, 0.2)",
                                }}
                                title={tx("وفقاً لاشتراطات العميل: صرف مباشر للبلازما أو الصفائح دون الحاجة لاختبار توافق", "Direct dispensing for plasma or platelets without requiring cross-match test")}
                              >
                                <span>⚡</span>
                                <span>{tx("صرف مباشر", "Direct Dispense")}</span>
                              </button>
                            )
                          ) : (
                            <span style={{ color: "#059669", fontWeight: "800", fontSize: "0.72rem", padding: "2px 4px" }}>
                              ✓ {tx("تم التسليم", "Delivered")}
                            </span>
                          )}

                          {/* زر فاتورة الطلب المجمعة إذا صُرف له أكياس */}
                          {onOpenOrderInvoice && c.assignedBags && (
                            <button
                              onClick={() => onOpenOrderInvoice(c)}
                              style={{
                                background: "#eff6ff",
                                border: "1px solid #bfdbfe",
                                color: "#1d4ed8",
                                padding: "3px 6px",
                                borderRadius: "5px",
                                fontSize: "0.70rem",
                                fontWeight: "800",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "3px",
                              }}
                              title={tx("طباعة فاتورة مجمّعة لكل الأكياس المصروفة لهذا الطلب", "Print grouped invoice for all bags dispensed on this order")}
                            >
                              <span>🧾</span>
                              <span>{tx("فاتورة مجمّعة", "Order Invoice")}</span>
                            </button>
                          )}

                          {/* زر استمارة طلب الدم الرسمية */}
                          <button
                            onClick={() => {
                              setSelectedCaseForOrderModal(c);
                              setShowComponentOrderModal(true);
                            }}
                            style={{
                              background: "#fff1f2",
                              border: "1px solid #fecdd3",
                              color: "#be123c",
                              padding: "3px 6px",
                              borderRadius: "5px",
                              fontSize: "0.70rem",
                              fontWeight: "800",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "2px",
                            }}
                            title={tx("فتح استمارة طلب الدم الرسمية", "Open official blood request form")}
                          >
                            <span>📋</span>
                            <span>{tx("استمارة", "Requisition")}</span>
                          </button>

                          {/* زر تحاليل بنك الدم والمناعة */}
                          <button
                            onClick={() => {
                              window.location.href = `/blood-bank?tab=lab-tests`;
                            }}
                            style={{
                              background: "#eff6ff",
                              border: "1px solid #bfdbfe",
                              color: "#1d4ed8",
                              padding: "3px 6px",
                              borderRadius: "5px",
                              fontSize: "0.70rem",
                              fontWeight: "800",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "2px",
                            }}
                            title={tx("فتح قسم تحاليل بنك الدم والمناعة (فصائل، كومبس مباشر وغير مباشر)", "Open Blood Bank & Immuno Lab Tests (ABO/Rh, Direct & Indirect Coombs)")}
                          >
                            <span>🩺</span>
                            <span>{tx("تحاليل", "Lab Tests")}</span>
                          </button>

                          {/* زر إضافة طلب جديد لنفس المريض */}
                          <button
                            onClick={() => openRepeatRequestModal(c)}
                            style={{
                              background: "#ecfdf5",
                              border: "1px solid #86efac",
                              color: "#15803d",
                              padding: "3px 6px",
                              borderRadius: "5px",
                              fontSize: "0.70rem",
                              fontWeight: "800",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "2px",
                            }}
                            title={tx("إضافة طلب جديد لنفس المريض بنفس البيانات الأساسية دون تعديل الطلب السابق", "Add a new request for the same patient with pre-filled basic info")}
                          >
                            <span>➕</span>
                            <span>{tx("إضافة", "Add")}</span>
                          </button>

                          {/* زر تعديل بيانات الحالة */}
                          <button
                            onClick={() => openEditModal(c)}
                            style={{
                              background: "#f1f5f9",
                              border: "1px solid #cbd5e1",
                              color: "#0f172a",
                              padding: "3px 6px",
                              borderRadius: "5px",
                              fontSize: "0.70rem",
                              fontWeight: "800",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "2px",
                            }}
                            title={tx("تعديل بيانات الحالة المسجلة", "Edit registered case data")}
                          >
                            <span>✏️</span>
                            <span>{tx("تعديل", "Edit")}</span>
                          </button>

                          {/* زر حذف الحالة */}
                          <button
                            onClick={() => handleDeleteCase(c)}
                            style={{
                              background: "#fee2e2",
                              border: "1px solid #fecaca",
                              color: "#991b1b",
                              padding: "3px 6px",
                              borderRadius: "5px",
                              fontSize: "0.70rem",
                              fontWeight: "800",
                              cursor: "pointer",
                            }}
                            title={tx("حذف الحالة المسجلة", "Delete registered case")}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: تسجيل حالة جديدة */}
      {showModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <div style={{ background: "#ffffff", borderRadius: "18px", width: "100%", maxWidth: "600px", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 25px 50px rgba(0,0,0,0.25)" }}>
            <div style={{ padding: "18px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: repeatSourceCase ? "#f0fdf4" : "#f8fafc" }}>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: repeatSourceCase ? "#166534" : "#0f172a" }}>
                {repeatSourceCase
                  ? `➕ ${tx("إضافة طلب جديد لنفس المريض", "Add New Request for Existing Patient")}`
                  : `📋 ${tx("تسجيل حالة طلب دم / مشتق جديد (Registration)", "Register New Blood / Component Request")}`}
              </h3>
              <button onClick={() => { setShowModal(false); setRepeatSourceCase(null); }} style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#64748b" }}>✕</button>
            </div>

            {repeatSourceCase && (
              <div style={{ margin: "14px 22px 0", padding: "10px 14px", background: "#ecfdf5", border: "1px solid #86efac", borderRadius: "10px", fontSize: "0.82rem", color: "#166534", fontWeight: "700" }}>
                🔄 {tx(
                  `تم تحميل البيانات الأساسية للمريض (${repeatSourceCase.patientName}) من الطلب رقم (${repeatSourceCase.caseNumber}). سيتم إنشاء طلب جديد منفصل تماماً ولن يتأثر الطلب السابق.`,
                  `Basic info for (${repeatSourceCase.patientName}) loaded from request (${repeatSourceCase.caseNumber}). A separate new request will be created without modifying the previous one.`
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ padding: "22px" }}>
              {/* نوع الطلب: عادي أو أم وطفل */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "16px", background: "#f8fafc", padding: "4px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, orderType: "STANDARD" })}
                  style={{
                    padding: "8px",
                    borderRadius: "7px",
                    border: "none",
                    fontWeight: "800",
                    fontSize: "0.80rem",
                    cursor: "pointer",
                    background: form.orderType === "STANDARD" ? "#0284c7" : "transparent",
                    color: form.orderType === "STANDARD" ? "white" : "#475569",
                  }}
                >
                  👤 {tx("طلب مريض عادي", "Standard Patient Order")}
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, orderType: "MOTHER_BABY" })}
                  style={{
                    padding: "8px",
                    borderRadius: "7px",
                    border: "none",
                    fontWeight: "800",
                    fontSize: "0.80rem",
                    cursor: "pointer",
                    background: form.orderType === "MOTHER_BABY" ? "#db2777" : "transparent",
                    color: form.orderType === "MOTHER_BABY" ? "white" : "#475569",
                  }}
                >
                  🤱 {tx("أوردر حجز دم (الأم والطفل)", "Mother & Baby Order")}
                </button>
              </div>

              {form.orderType === "MOTHER_BABY" && (
                <div style={{ background: "#fdf2f8", border: "1.5px solid #fbcfe8", borderRadius: "12px", padding: "12px 14px", marginBottom: "14px" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: "900", color: "#9d174d", marginBottom: "8px" }}>
                    🤱 {tx("بيانات الأم وفصيلتها (للتوافق المزدوج — الصرف النهائي باسم الطفل فقط)", "Mother Info & Typing (Dual Cross-Match — Issued in Baby's Name Only)")}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 0.8fr", gap: "10px" }}>
                    <div>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.76rem", color: "#831843" }}>{tx("اسم الأم بالكامل *", "Mother Full Name *")}</label>
                      <input
                        type="text"
                        required
                        className="input-field"
                        placeholder={tx("فاطمة محمد...", "Mother Name...")}
                        value={form.motherName}
                        onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                        style={{ width: "100%", padding: "6px 8px" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "700", fontSize: "0.76rem", color: "#831843" }}>{tx("الرقم القومي/الطبي للأم", "Mother ID / MRN")}</label>
                      <input
                        type="text"
                        className="input-field"
                        value={form.motherNationalId}
                        onChange={(e) => setForm({ ...form, motherNationalId: e.target.value })}
                        style={{ width: "100%", padding: "6px 8px" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "800", fontSize: "0.76rem", color: "#831843" }}>{tx("فصيلة الأم *", "Mother Blood Group *")}</label>
                      <select
                        className="input-field"
                        value={form.motherBloodGroup}
                        onChange={(e) => setForm({ ...form, motherBloodGroup: e.target.value })}
                        style={{ width: "100%", padding: "6px 8px", fontWeight: "800" }}
                      >
                        <option value="PENDING">{tx("بانتظار الفحص", "PENDING")}</option>
                        {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* اسم المريض / الطفل */}
              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", marginBottom: "5px", fontWeight: "800", fontSize: "0.86rem" }}>
                  {form.orderType === "MOTHER_BABY"
                    ? tx("اسم الطفل بالكامل * (سيتم صرف الكيس باسم الطفل فقط)", "Baby Full Name * (Issued in Baby's Name Only)")
                    : tx("اسم الحالة / المريض بالكامل *", "Patient Full Name *")}
                </label>
                <input
                  type="text"
                  required
                  className="input-field"
                  placeholder={tx("محمد أحمد إبراهيم", "e.g. John Smith")}
                  value={form.patientName}
                  onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                  style={{ width: "100%" }}
                />
              </div>

              {/* الرقم الطبي والرقم القومي */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("الرقم الطبي (تلقائي إن تُرِك فارغاً)", "Medical Record No. (Auto if blank)")}</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder={tx("تلقائي: MRN-2026-XXXX", "Auto: MRN-2026-XXXX")}
                    value={form.medicalRecordNo}
                    onChange={(e) => setForm({ ...form, medicalRecordNo: e.target.value })}
                    style={{ width: "100%" }}
                  />
                  <small style={{ color: "#64748b", fontSize: "0.72rem" }}>{tx("يتم توليده تلقائياً من المنظومة تسلسلياً", "Automatically generated sequentially by system")}</small>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("الرقم القومي (في حال عدم وجود رقم طبي)", "National ID (if MRN not available)")}</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="2950101..."
                    value={form.nationalId}
                    onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
                    style={{ width: "100%" }}
                  />
                </div>
              </div>

              {/* الهاتف وفصيلة دم المريض */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("رقم الهاتف", "Phone Number")}</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="010..."
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    style={{ width: "100%" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("فصيلة دم المريض", "Patient Blood Group")}</label>
                  <select
                    className="input-field"
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    style={{ width: "100%" }}
                  >
                    {bloodGroups.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* قائمة المشتقات والخدمات الطبية المطلوبة لنفس الطلب */}
              <div style={{ marginBottom: "14px", background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: "10px", padding: "10px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
                  <label style={{ fontWeight: "800", fontSize: "0.85rem", color: "#0f172a", display: "flex", alignItems: "center", gap: "5px" }}>
                    <span>🩸</span> {tx("المشتقات والخدمات المطلوبة لنفس الريكويست *", "Requested Components & Services *")}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        requestedItems: [...form.requestedItems, { component: "FFP", quantity: 1 }],
                      });
                    }}
                    style={{
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      border: "1px solid #93c5fd",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "0.74rem",
                      fontWeight: "800",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    ➕ {tx("إضافة مشتق إضافي (دم، بلازما، صفائح...)", "+ Add Another Component")}
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {form.requestedItems.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "24px 1fr 90px auto",
                        gap: "8px",
                        alignItems: "center",
                        background: "#ffffff",
                        padding: "6px 8px",
                        borderRadius: "7px",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      <span style={{ fontWeight: "800", color: "#64748b", fontSize: "0.78rem", textAlign: "center" }}>
                        #{idx + 1}
                      </span>

                      <div>
                        <select
                          className="input-field"
                          value={item.component}
                          onChange={(e) => {
                            const updated = [...form.requestedItems];
                            updated[idx].component = e.target.value;
                            setForm({ ...form, requestedItems: updated });
                          }}
                          style={{ width: "100%", padding: "6px 8px", fontSize: "0.82rem" }}
                        >
                          {componentsList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} {c.needsXm ? tx("(يتطلب توافق)", "(Requires XM)") : tx("(صرف مباشر)", "(Direct Issue)")}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          className="input-field"
                          value={item.quantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            const updated = [...form.requestedItems];
                            updated[idx].quantity = val === "" ? ("" as any) : parseInt(val) || 1;
                            setForm({ ...form, requestedItems: updated });
                          }}
                          onBlur={() => {
                            const updated = [...form.requestedItems];
                            if (!updated[idx].quantity || Number(updated[idx].quantity) < 1) {
                              updated[idx].quantity = 1;
                              setForm({ ...form, requestedItems: updated });
                            }
                          }}
                          style={{ width: "100%", padding: "6px 8px", fontSize: "0.82rem", textAlign: "center" }}
                          title={tx("عدد الأكياس المطلوبة", "Quantity")}
                        />
                      </div>

                      <div>
                        {form.requestedItems.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = form.requestedItems.filter((_, i) => i !== idx);
                              setForm({ ...form, requestedItems: updated });
                            }}
                            title={tx("حذف", "Remove")}
                            style={{
                              background: "#fee2e2",
                              color: "#dc2626",
                              border: "1px solid #fca5a5",
                              borderRadius: "5px",
                              width: "28px",
                              height: "28px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              fontWeight: "900",
                              fontSize: "0.8rem",
                            }}
                          >
                            ✕
                          </button>
                        ) : (
                          <div style={{ width: "28px" }} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* المعاملة المالية والأولوية */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "800", fontSize: "0.85rem", color: "#059669" }}>
                    {tx("المعاملة المالية للصرف *", "Financial Action *")}
                  </label>
                  <select
                    className="input-field"
                    value={form.financialAction}
                    onChange={(e) => setForm({ ...form, financialAction: e.target.value })}
                    style={{ width: "100%", borderColor: "#10b981" }}
                  >
                    <option value="CASH">{tx("نقدي (Cash)", "Cash")}</option>
                    <option value="INSURANCE">{tx("تأمين صحي", "Health Insurance")}</option>
                    <option value="STATE_EXPENSE">{tx("نفقة الدولة (State Expense)", "State Expense")}</option>
                    <option value="CREDIT">{tx("آجل (Credit)", "Credit")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("درجة الأولوية", "Priority Level")}</label>
                  <select
                    className="input-field"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    style={{ width: "100%" }}
                  >
                    <option value="NORMAL">{tx("عادية (Normal)", "Normal")}</option>
                    <option value="URGENT">{tx("عاجلة (Urgent)", "Urgent")}</option>
                    <option value="EMERGENCY">{tx("طوارئ قصوى (Emergency)", "Emergency (STAT)")}</option>
                  </select>
                </div>
              </div>

              {/* القسم والمستشفى والطبيب */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("القسم / المستشفى الطالبة", "Requesting Ward / Hospital")}</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder={tx("العناية المركزة / العمليات", "ICU / OR / Inpatient")}
                    value={form.hospitalLocation}
                    onChange={(e) => setForm({ ...form, hospitalLocation: e.target.value })}
                    style={{ width: "100%" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("اسم الطبيب المعالج", "Attending Physician")}</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder={tx("د. استشاري الجراحة", "Dr. Surgeon")}
                    value={form.doctorName}
                    onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
                    style={{ width: "100%" }}
                  />
                </div>
              </div>

              {/* ملاحظات */}
              <div style={{ marginBottom: "18px" }}>
                <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem" }}>{tx("ملاحظات طبية أو إدارية", "Medical or Admin Notes")}</label>
                <textarea
                  className="input-field"
                  rows={2}
                  placeholder={tx("أي توصيات خاصة بالصرف أو النقل...", "Any instructions for dispensing or transport...")}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  style={{ width: "100%" }}
                />
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "14px" }}>
                <button type="button" onClick={() => { setShowModal(false); setRepeatSourceCase(null); }} className="btn" style={{ background: "#f1f5f9" }}>{tx("إلغاء", "Cancel")}</button>
                <button type="submit" disabled={loading} className="btn btn-primary" style={{ background: repeatSourceCase ? "#059669" : "#0284c7", border: "none", padding: "10px 24px" }}>
                  {loading ? tx("جاري الحفظ...", "Saving...") : repeatSourceCase ? tx("حفظ وإضافة الطلب الجديد", "Save New Request") : tx("حفظ وتسجيل الحالة", "Save & Register Request")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* مودال تعديل بيانات الحالة المسجلة */}
      {showEditModal && editingCase && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", backdropFilter: "blur(2px)" }}>
          <div style={{ background: "#ffffff", borderRadius: "18px", width: "100%", maxWidth: "680px", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 40px rgba(0,0,0,0.25)", border: "1px solid #e2e8f0" }}>
            <div style={{ padding: "18px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)", color: "#ffffff", borderTopLeftRadius: "18px", borderTopRightRadius: "18px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "1.4rem" }}>✏️</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800" }}>
                    {tx("تعديل بيانات الحالة:", "Edit Case:")} {editingCase.patientName}
                  </h3>
                  <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>{tx("كود الطلب:", "Order Code:")} {editingCase.caseNumber}</span>
                </div>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: "30px", height: "30px", color: "white", cursor: "pointer", fontWeight: "bold" }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px 24px" }}>
              {/* اسم المريض والرقم الطبي */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>
                    {tx("اسم المريض / الحالة بالكامل", "Patient Full Name")} <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    value={editForm.patientName}
                    onChange={(e) => setEditForm({ ...editForm, patientName: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>
                    {tx("الرقم الطبي للمريض (Medical Record #)", "Medical Record No. (MRN)")}
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={editForm.medicalRecordNo}
                    onChange={(e) => setEditForm({ ...editForm, medicalRecordNo: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
              </div>

              {/* الرقم القومي ورقم الهاتف */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>
                    {tx("الرقم القومي (National ID)", "National ID")}
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={editForm.nationalId}
                    onChange={(e) => setEditForm({ ...editForm, nationalId: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>
                    {tx("رقم الهاتف للتواصل", "Contact Phone")}
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
              </div>

              {/* فصيلة الدم */}
              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("فصيلة دم المريض", "Patient Blood Group")}</label>
                <select
                  className="input-field"
                  value={editForm.bloodGroup}
                  onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                >
                  {bloodGroups.map((g) => (
                    <option key={g} value={g}>{g === "PENDING" ? tx("قيد التحديد (PENDING)", "Pending Determination") : g}</option>
                  ))}
                </select>
              </div>

              {/* قائمة المشتقات والخدمات الطبية المطلوبة لنفس الطلب (Multi-Component Requisition) */}
              <div style={{ marginBottom: "16px", background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "10px", padding: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                  <label style={{ fontWeight: "800", fontSize: "0.85rem", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
                    <span>🩸</span> {tx("المشتقات والخدمات المطلوبة لنفس الريكويست:", "Requested Blood Components (Same Request):")}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({
                        ...editForm,
                        requestedItems: [...editForm.requestedItems, { component: "FFP", quantity: 1 }],
                      });
                    }}
                    style={{
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      border: "1.5px dashed #93c5fd",
                      padding: "4px 10px",
                      borderRadius: "6px",
                      fontSize: "0.78rem",
                      fontWeight: "800",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    ➕ {tx("إضافة مشتق إضافي لنفس الطلب (بلازما، صفائح، دم...)", "+ Add Another Component to this Request")}
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {editForm.requestedItems.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "24px 1fr 90px auto",
                        gap: "8px",
                        alignItems: "center",
                        background: "#ffffff",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      <span style={{ fontWeight: "900", color: "#64748b", fontSize: "0.8rem", textAlign: "center" }}>
                        #{idx + 1}
                      </span>

                      <div>
                        <select
                          className="input-field"
                          value={item.component}
                          onChange={(e) => {
                            const updated = [...editForm.requestedItems];
                            updated[idx].component = e.target.value;
                            setEditForm({ ...editForm, requestedItems: updated });
                          }}
                          style={{ width: "100%", padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem" }}
                        >
                          {componentsList.map((comp) => (
                            <option key={comp.id} value={comp.id}>{comp.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          className="input-field"
                          value={item.quantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            const updated = [...editForm.requestedItems];
                            updated[idx].quantity = val === "" ? ("" as any) : parseInt(val) || 1;
                            setEditForm({ ...editForm, requestedItems: updated });
                          }}
                          onBlur={() => {
                            const updated = [...editForm.requestedItems];
                            if (!updated[idx].quantity || Number(updated[idx].quantity) < 1) {
                              updated[idx].quantity = 1;
                              setEditForm({ ...editForm, requestedItems: updated });
                            }
                          }}
                          style={{ width: "100%", padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "center" }}
                          title={tx("عدد الأكياس", "Quantity")}
                        />
                      </div>

                      <div>
                        {editForm.requestedItems.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = editForm.requestedItems.filter((_, i) => i !== idx);
                              setEditForm({ ...editForm, requestedItems: updated });
                            }}
                            title={tx("حذف المشتق من الطلب", "Remove component")}
                            style={{
                              background: "#fee2e2",
                              color: "#dc2626",
                              border: "1px solid #fca5a5",
                              borderRadius: "6px",
                              width: "30px",
                              height: "30px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              fontWeight: "900",
                              fontSize: "0.8rem",
                            }}
                          >
                            ✕
                          </button>
                        ) : (
                          <div style={{ width: "30px" }} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* القسم والمستشفى والطبيب */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("القسم / المستشفى الطالبة", "Requesting Department / Hospital")}</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editForm.hospitalLocation}
                    onChange={(e) => setEditForm({ ...editForm, hospitalLocation: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("اسم الطبيب المعالج", "Treating Physician")}</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editForm.doctorName}
                    onChange={(e) => setEditForm({ ...editForm, doctorName: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </div>
              </div>

              {/* المعاملة المالية والأولوية وحالة الطلب */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("المعاملة المالية", "Financial Category")}</label>
                  <select
                    className="input-field"
                    value={editForm.financialAction}
                    onChange={(e) => setEditForm({ ...editForm, financialAction: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  >
                    <option value="CASH">{tx("نقدي (Cash)", "Cash")}</option>
                    <option value="GOV_HOSPITAL">{tx("مستشفى حكومي", "Gov Hospital")}</option>
                    <option value="INSURANCE">{tx("تأمين صحي", "Health Insurance")}</option>
                    <option value="STATE_EXPENSE">{tx("نفقة دولة", "State Expense")}</option>
                    <option value="CREDIT">{tx("آجل", "Credit")}</option>
                    <option value="FREE">{tx("مجاني / إعفاء", "Free / Exemption")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("درجة الأولوية", "Priority Level")}</label>
                  <select
                    className="input-field"
                    value={editForm.priority}
                    onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  >
                    <option value="NORMAL">{tx("عادي (Normal)", "Normal")}</option>
                    <option value="URGENT">{tx("عاجل (Urgent)", "Urgent")}</option>
                    <option value="EMERGENCY">{tx("طوارئ قصوى (Emergency)", "Emergency")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("حالة الطلب", "Order Status")}</label>
                  <select
                    className="input-field"
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
                    style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700" }}
                  >
                    <option value="PENDING">{tx("⏳ بانتظار التنفيذ (PENDING)", "⏳ Pending")}</option>
                    <option value="IN_PROGRESS">{tx("🔬 قيد التوافق", "🔬 In Cross-Match")} (IN_PROGRESS)</option>
                    <option value="READY_FOR_ISSUE">{tx("📤 قيد الصرف", "📤 Ready for Issue")} (READY_FOR_ISSUE)</option>
                    <option value="COMPLETED">{tx("✅ تم الصرف والتسليم (COMPLETED)", "✅ Completed & Issued")}</option>
                    <option value="CANCELLED">{tx("❌ ملغي (CANCELLED)", "❌ Cancelled")}</option>
                  </select>
                </div>
              </div>

              {/* ملاحظات */}
              <div style={{ marginBottom: "18px" }}>
                <label style={{ display: "block", marginBottom: "5px", fontWeight: "700", fontSize: "0.85rem", color: "#1e293b" }}>{tx("ملاحظات طبية أو إدارية", "Medical or Administrative Notes")}</label>
                <textarea
                  className="input-field"
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "14px" }}>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="btn"
                  style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", padding: "9px 18px", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}
                >{tx("إلغاء", "Cancel")}</button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary"
                  style={{ background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)", color: "#ffffff", border: "none", padding: "9px 24px", borderRadius: "8px", fontWeight: "800", cursor: "pointer" }}
                >
                  {loading ? tx("جاري الحفظ...", "Saving...") : tx("💾 حفظ التعديلات", "💾 Save Changes")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: طباعة باركود أنبوبة وطلب المريض */}
      {selectedCaseForBarcode && (
        <PatientCaseBarcodeModal
          patientCase={selectedCaseForBarcode}
          onClose={() => setSelectedCaseForBarcode(null)}
        />
      )}

      {/* Modal: استمارة طلب دم رسمية متقدمة */}
      {showComponentOrderModal && (
        <BloodComponentOrderModal
          existingCase={selectedCaseForOrderModal}
          units={units}
          onClose={() => {
            setShowComponentOrderModal(false);
            setSelectedCaseForOrderModal(null);
          }}
          onSuccess={async (savedCase, msg) => {
            setShowComponentOrderModal(false);
            setSelectedCaseForOrderModal(null);
            alert(msg);
            await onRefresh();
          }}
          onDirectIssue={onDirectIssue}
          onStartCrossMatch={onStartCrossMatch}
        />
      )}
    </div>
  );
}

