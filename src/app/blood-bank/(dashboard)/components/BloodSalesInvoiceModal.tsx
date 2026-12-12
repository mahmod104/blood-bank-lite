"use client";

import { useState, useMemo } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface BloodSalesInvoiceModalProps {
  issuance: any;
  allIssuances?: any[];
  onClose: () => void;
}

export default function BloodSalesInvoiceModal({ issuance, allIssuances = [], onClose }: BloodSalesInvoiceModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();

  const orderMatch = (issuance?.notes || "").match(/REQ-\d{4}-\d+/i);
  const orderCaseNumber = orderMatch ? orderMatch[0].toUpperCase() : "";

  const groupedOrderIssuances = useMemo(() => {
    if (!issuance) return [];
    if (!orderCaseNumber || !allIssuances || allIssuances.length === 0) return [issuance];
    const matched = allIssuances.filter(
      (item) => (item.notes || "").toUpperCase().includes(orderCaseNumber)
    );
    return matched.length > 0 ? matched : [issuance];
  }, [issuance, allIssuances, orderCaseNumber]);

  const [viewMode, setViewMode] = useState<"GROUPED" | "SINGLE">(
    groupedOrderIssuances.length > 1 ? "GROUPED" : "SINGLE"
  );

  if (!issuance) return null;

  const isGrouped = viewMode === "GROUPED" && groupedOrderIssuances.length > 1;
  const activeItems = isGrouped ? groupedOrderIssuances : [issuance];
  const totalAmount = activeItems.reduce((sum, item) => sum + Number(item.price || 0), 0);

  const unit = issuance.unit || {};
  const isGov = issuance.financialAction === "GOV_HOSPITAL";
  const isPrivate = issuance.financialAction === "PRIVATE_HOSPITAL";
  const isInsurance = issuance.financialAction === "INSURANCE";
  const isFree = issuance.financialAction === "FREE";

  const getTierLabel = () => {
    if (isGov) return tx("تسعيرة موحدة معتمدة - مستشفيات حكومية", "Standard Approved Pricing - Gov Hospitals");
    if (isPrivate) return tx("تسعيرة القطاع الخاص والمراكز الاستثمارية", "Private Sector & Investment Pricing");
    if (isInsurance) return tx("تأمين صحي / نفقة دولة", "Health Insurance / State Expense");
    if (isFree) return tx("إعفاء طوارئ / مجاني", "Emergency Exemption / Free");
    return tx("صرف نقدي داخلي للمريض", "Internal Cash Issue to Patient");
  };

  const getBadgeColor = () => {
    if (isGov) return { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8", icon: "🏛️" };
    if (isPrivate) return { bg: "#faf5ff", border: "#a855f7", text: "#7e22ce", icon: "🏢" };
    if (isInsurance) return { bg: "#ecfdf5", border: "#10b981", text: "#047857", icon: "🛡️" };
    if (isFree) return { bg: "#fef2f2", border: "#ef4444", text: "#b91c1c", icon: "🎁" };
    return { bg: "#f0fdf4", border: "#22c55e", text: "#15803d", icon: "💵" };
  };

  const badge = getBadgeColor();

  const handlePrint = () => {
    window.print();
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
        id="blood-sales-invoice-print-area"
        style={{
          background: "#ffffff",
          borderRadius: "18px",
          width: "100%",
          maxWidth: "680px",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid #e2e8f0",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "20px 24px",
            background: isGov 
              ? "linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)" 
              : isPrivate 
              ? "linear-gradient(135deg, #4c1d95 0%, #6b21a8 100%)"
              : "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "1.8rem" }}>🧾</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "900" }}>
                {isGrouped
                  ? tx(`فاتورة طلب مجمّعة (${orderCaseNumber})`, `Grouped Order Invoice (${orderCaseNumber})`)
                  : isGov || isPrivate
                  ? tx("فاتورة بيع وإذن خروج كيس دم", "Blood Unit Sales Invoice & Release Order")
                  : tx("إذن صرف دم رسمي وإشعار سداد", "Official Blood Release Voucher & Payment Notice")}
              </h3>
              <p style={{ margin: "2px 0 0", opacity: 0.85, fontSize: "0.8rem" }}>
                {isGrouped
                  ? `${tx("إجمالي الأكياس المصروفة للطلب:", "Total Dispensed Bags:")} ${activeItems.length} • ${orderCaseNumber}`
                  : `Official Blood Dispense & Sales Voucher • ${issuance.issuanceNumber}`}
              </p>
            </div>
          </div>

          <div className="no-print" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {groupedOrderIssuances.length > 1 && (
              <button
                type="button"
                onClick={() => setViewMode(isGrouped ? "SINGLE" : "GROUPED")}
                style={{
                  background: "rgba(255,255,255,0.18)",
                  border: "1px solid rgba(255,255,255,0.35)",
                  borderRadius: "8px",
                  padding: "5px 10px",
                  fontSize: "0.76rem",
                  fontWeight: "800",
                  cursor: "pointer",
                  color: "#ffffff",
                }}
              >
                {isGrouped
                  ? tx("عرض هذا الكيس فقط", "Single Bag Only")
                  : tx(`تجميع الطلب (${groupedOrderIssuances.length} أكياس)`, `Group Order (${groupedOrderIssuances.length} bags)`)}
              </button>
            )}
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.15)",
                border: "none",
                borderRadius: "50%",
                width: "32px",
                height: "32px",
                fontSize: "1rem",
                cursor: "pointer",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Invoice Body */}
        <div style={{ padding: "26px" }}>
          {/* Top Banner / Ministry Details */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "2px dashed #cbd5e1",
              paddingBottom: "16px",
              marginBottom: "20px",
            }}
          >
            <div>
              <h4 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800", color: "#0f172a" }}>
                {tx("🏥 المركز الإقليمي لبنك الدم والمشتقات", "🏥 Regional Blood Transfusion & Components Center")}
              </h4>
              <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: "0.8rem" }}>
                {tx("قسم الصرف والمبيعات والتعاقدات الخارجية", "Issuing, Sales & External Contracts Department")}
              </p>
            </div>

            <div style={{ textAlign: "left" }}>
              <div style={{ fontSize: "0.82rem", color: "#64748b" }}>{tx("رقم المستند:", "Document No:")}</div>
              <div style={{ fontSize: "1.05rem", fontWeight: "900", color: "#be123c", fontFamily: "monospace" }}>
                {issuance.issuanceNumber}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#94a3b8", marginTop: "2px" }}>
                {new Date(issuance.issuingDate).toLocaleString("ar-EG")}
              </div>
            </div>
          </div>

          {/* Destination & Tier Badge */}
          <div
            style={{
              background: badge.bg,
              border: `1px solid ${badge.border}`,
              borderRadius: "12px",
              padding: "14px 18px",
              marginBottom: "20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <div>
              <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: "700" }}>{tx("الجهة المستلمة / المشتري:", "Recipient / Purchaser:")}</div>
              <div style={{ fontSize: "1.15rem", fontWeight: "900", color: badge.text, marginTop: "2px" }}>
                {badge.icon} {issuance.patientName || issuance.hospitalLocation || tx("مستشفى خارجي", "External Hospital")}
              </div>
              {issuance.medicalRecordNo && (
                <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "2px" }}>
                  {tx("رقم أمر التوريد / الملف:", "Order / Record No:")} <strong style={{ color: "#0f172a" }}>{issuance.medicalRecordNo}</strong>
                </div>
              )}
            </div>

            <div style={{ textAlign: "left" }}>
              <span
                style={{
                  display: "inline-block",
                  padding: "5px 12px",
                  borderRadius: "20px",
                  background: "#ffffff",
                  border: `1px solid ${badge.border}`,
                  fontSize: "0.82rem",
                  fontWeight: "800",
                  color: badge.text,
                }}
              >
                {getTierLabel()}
              </span>
            </div>
          </div>

          {/* Unit Details Table */}
          <div style={{ marginBottom: "22px" }}>
            <h5 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b" }}>
              {tx("📦 تفاصيل كيس الدم المصروف:", "📦 Dispensed Blood Bag Details:")}
            </h5>
            <div
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                overflow: "hidden",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.88rem" }}>
                {isGrouped ? (
                  <>
                    <thead>
                      <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1", fontSize: "0.80rem", color: "#334155" }}>
                        <th style={{ padding: "8px 10px" }}>#</th>
                        <th style={{ padding: "8px 10px" }}>{tx("رقم الكيس", "Bag No.")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("المشتق", "Component")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("الفصيلة", "Group")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("رقم الإذن", "Voucher")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("التاريخ", "Date")}</th>
                        <th style={{ padding: "8px 10px" }}>{tx("السعر", "Price")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeItems.map((item, idx) => {
                        const u = item.unit || {};
                        return (
                          <tr key={item.id || idx} style={{ borderBottom: "1px solid #e2e8f0", background: idx % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                            <td style={{ padding: "8px 10px", fontWeight: "700", color: "#64748b" }}>{idx + 1}</td>
                            <td style={{ padding: "8px 10px", fontWeight: "900", color: "#0f172a" }} dir="ltr">#{u.bagNumber || "—"}</td>
                            <td style={{ padding: "8px 10px", fontWeight: "700", color: "#334155" }}>{formatComponent(u.component || "Packed RBCs")}</td>
                            <td style={{ padding: "8px 10px", fontWeight: "900", color: "#be123c" }} dir="ltr">{u.bloodGroup || item.patientBloodGroup || "—"}</td>
                            <td style={{ padding: "8px 10px", fontFamily: "monospace", fontSize: "0.78rem", color: "#475569" }}>{item.issuanceNumber}</td>
                            <td style={{ padding: "8px 10px", fontSize: "0.78rem", color: "#475569" }}>{formatDate(item.issuingDate || item.createdAt)}</td>
                            <td style={{ padding: "8px 10px", fontWeight: "800", color: "#0f172a" }}>
                              {Number(item.price || 0).toLocaleString(isEn ? "en-US" : "ar-EG")} {tx("ج.م", "EGP")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </>
                ) : (
                <tbody>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569", width: "35%" }}>{tx("رقم كيس الدم:", "Bag Number:")}</td>
                    <td style={{ padding: "10px 14px", fontWeight: "900", color: "#0f172a" }}>#{unit.bagNumber || "—"}</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569" }}>{tx("الفصيلة والمشتق:", "Blood Group & Component:")}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "3px 10px",
                          borderRadius: "6px",
                          background: "#be123c",
                          color: "#ffffff",
                          fontWeight: "900",
                          fontSize: "0.95rem",
                          marginLeft: "8px",
                        }}
                      >
                        {unit.bloodGroup || issuance.patientBloodGroup || "O+"}
                      </span>
                      <span style={{ fontWeight: "700", color: "#334155" }}>
                        {unit.component || "Packed RBCs"}
                      </span>
                    </td>
                  </tr>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569" }}>{tx("الباركود الكودي:", "Barcode:")}</td>
                    <td style={{ padding: "10px 14px", fontFamily: "monospace", color: "#64748b" }}>
                      {unit.barcode || "—"}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569" }}>{tx("الحجم والحالة:", "Volume & Status:")}</td>
                    <td style={{ padding: "10px 14px", color: "#334155" }}>
                      {unit.volumeMl || 450} {tx("مل | سليم ومفحوص فيروسياً بنجاح (Non-Reactive)", "ml | Safe & Virus Screened (Non-Reactive)")}
                    </td>
                  </tr>
                  {unit.expiryDate && (
                    <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                      <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569" }}>{tx("تاريخ الصلاحية:", "Expiry Date:")}</td>
                      <td style={{ padding: "10px 14px", color: "#dc2626", fontWeight: "800" }}>
                        {new Date(unit.expiryDate).toLocaleDateString("ar-EG")}
                      </td>
                    </tr>
                  )}
                  {issuance.crossMatchResult && (
                    <tr>
                      <td style={{ padding: "10px 14px", fontWeight: "700", color: "#475569" }}>{tx("التطابق (Cross Match):", "Cross Match:")}</td>
                      <td style={{ padding: "10px 14px", color: "#059669", fontWeight: "800" }}>
                        ✓ {issuance.crossMatchResult === "COMPATIBLE" ? tx("متوافق 100%", "Compatible 100%") : issuance.crossMatchResult}
                      </td>
                    </tr>
                  )}
                </tbody>
                )}
              </table>
            </div>
          </div>

          {/* Pricing Calculation Summary Box */}
          <div
            style={{
              background: "#f8fafc",
              border: "2px solid #e2e8f0",
              borderRadius: "14px",
              padding: "16px 20px",
              marginBottom: "24px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <span style={{ fontSize: "0.9rem", color: "#64748b", fontWeight: "700" }}>
                {isGrouped ? tx("فئة التسعيرة", "Pricing Tier") : tx("سعر بيع / صرف الكيس", "Bag Price")} ({getTierLabel()}):
              </span>
              <span style={{ fontSize: "1.1rem", fontWeight: "800", color: "#0f172a" }}>
                {totalAmount.toLocaleString(isEn ? "en-US" : "ar-EG")} {tx("ج.م", "EGP")}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <span style={{ fontSize: "0.85rem", color: "#64748b" }}>
                {tx("الكمية:", "Quantity:")}
              </span>
              <span style={{ fontSize: "0.9rem", fontWeight: "700", color: "#0f172a" }}>
                {activeItems.length} {tx(activeItems.length > 1 ? "أكياس دم / مشتقات" : "كيس دم", activeItems.length > 1 ? "Blood Bags / Components" : "Blood Bag")}
              </span>
            </div>
            <div
              style={{
                borderTop: "1px dashed #cbd5e1",
                paddingTop: "10px",
                marginTop: "10px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: "1.05rem", fontWeight: "900", color: "#0f172a" }}>
                {tx("المبلغ الإجمالي المستحق:", "Total Amount Due:")}
              </span>
              <span
                style={{
                  fontSize: "1.5rem",
                  fontWeight: "900",
                  color: isGov ? "#1d4ed8" : isPrivate ? "#7e22ce" : "#059669",
                }}
              >
                {totalAmount.toLocaleString(isEn ? "en-US" : "ar-EG")} <span style={{ fontSize: "0.9rem" }}>{tx("جنيه مصري", "EGP")}</span>
              </span>
            </div>
          </div>

          {/* Signatures & Stamp */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: "16px",
              marginTop: "20px",
              paddingTop: "16px",
              borderTop: "1px solid #e2e8f0",
              textAlign: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("مسؤول بنك الدم / الكيميائي", "Blood Bank Officer / Chemist")}</div>
              <div style={{ height: "45px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800", color: "#0f172a" }}>
                {issuance.issuedBy || tx("فني بنك الدم", "Blood Bank Tech")}
              </div>
              <div style={{ borderTop: "1px dotted #94a3b8", width: "80%", margin: "0 auto", paddingTop: "4px", fontSize: "0.75rem", color: "#94a3b8" }}>
                {tx("التوقيع والاعتماد", "Signature & Approval")}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("المستلم / مندوب المستشفى", "Recipient / Hospital Rep")}</div>
              <div style={{ height: "45px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800", color: "#0f172a" }}>
                {issuance.receiverName || tx("المستلم المعتمد", "Authorized Recipient")}
              </div>
              <div style={{ borderTop: "1px dotted #94a3b8", width: "80%", margin: "0 auto", paddingTop: "4px", fontSize: "0.75rem", color: "#94a3b8" }}>
                {tx("التوقيع والاستلام", "Signature & Receipt")}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("خاتم الصرف والاعتماد", "Official Stamp & Approval")}</div>
              <div
                style={{
                  height: "45px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    border: "2px dashed #be123c",
                    borderRadius: "50%",
                    width: "48px",
                    height: "48px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#be123c",
                    fontSize: "0.65rem",
                    fontWeight: "900",
                    transform: "rotate(-12deg)",
                  }}
                >{tx("معتمد", "Approved")}</div>
              </div>
              <div style={{ borderTop: "1px dotted #94a3b8", width: "80%", margin: "0 auto", paddingTop: "4px", fontSize: "0.75rem", color: "#94a3b8" }}>
                {tx("خاتم المنظومة", "Official Seal")}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div
            className="no-print"
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              marginTop: "24px",
              paddingTop: "16px",
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <button
              onClick={onClose}
              style={{
                padding: "10px 20px",
                borderRadius: "10px",
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#334155",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >{tx("إغلاق", "Close")}</button>
            <button
              onClick={handlePrint}
              style={{
                padding: "10px 24px",
                borderRadius: "10px",
                border: "none",
                background: isGov 
                  ? "linear-gradient(135deg, #1d4ed8, #2563eb)" 
                  : isPrivate 
                  ? "linear-gradient(135deg, #7e22ce, #9333ea)"
                  : "linear-gradient(135deg, #059669, #10b981)",
                color: "#ffffff",
                fontWeight: "800",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                boxShadow: "0 4px 12px rgba(0, 0, 0, 0.15)",
              }}
            >
              <span>🖨️</span>
              <span>{tx("طباعة الفاتورة الرسمية", "Print Official Invoice")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
