"use client";

import { useState } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface DisposalPrintModalProps {
  records: any[];
  title?: string;
  departmentFilter?: string;
  onClose: () => void;
}

export default function DisposalPrintModal({
  records = [],
  title,
  departmentFilter = "ALL",
  onClose,
}: DisposalPrintModalProps) {
  const { isEn, tx, formatComponent, formatDate, formatDateTime, translateText, dir } = useBloodBankLanguage();
  const [isLandscape, setIsLandscape] = useState(true);

  const handlePrint = () => {
    window.print();
  };

  const now = new Date();
  const protocolNumber = `DIS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Counts by component
  const rbcCount = records.filter((r) => {
    const c = (r.component || "").toLowerCase();
    return c.includes("rbc") || c.includes("حمراء") || c.includes("packed");
  }).length;

  const plasmaCount = records.filter((r) => {
    const c = (r.component || "").toLowerCase();
    return c.includes("plasma") || c.includes("ffp") || c.includes("fp") || c.includes("بلازما") || c.includes("كرايو") || c.includes("cryo");
  }).length;

  const plateletsCount = records.filter((r) => {
    const c = (r.component || "").toLowerCase();
    return c.includes("platelet") || c.includes("صفائح") || c.includes("plt");
  }).length;

  const otherCount = records.length - (rbcCount + plasmaCount + plateletsCount);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        zIndex: 2500,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          width: "100%",
          maxWidth: isLandscape ? "1160px" : "940px",
          borderRadius: "16px",
          boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
          overflow: "hidden",
          maxHeight: "94vh",
          display: "flex",
          flexDirection: "column",
          transition: "max-width 0.2s ease",
        }}
      >
        {/* Top Control Bar (Hidden on print) */}
        <div
          className="no-print"
          style={{
            padding: "12px 20px",
            background: "#0f172a",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #334155",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.3rem" }}>🖨️</span>
            <div>
              <span style={{ fontWeight: "800", fontSize: "0.95rem", display: "block" }}>
                {title || tx("معاينة طباعة محضر إعدام وإسقاط تالف بيولوجي رسمي", "Print Preview - Official Medical Disposal & Waste Protocol")}
              </span>
              <small style={{ color: "#94a3b8", fontSize: "0.76rem" }}>
                {tx(`إجمالي الأكياس المشمولة بالمحضر: ${records.length} كيس`, `Total units included in protocol: ${records.length} bags`)}
              </small>
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            {/* زر تبديل الاتجاه (طولي / عرضي) */}
            <button
              type="button"
              onClick={() => setIsLandscape(!isLandscape)}
              style={{
                backgroundColor: isLandscape ? "#1e293b" : "#334155",
                color: "#38bdf8",
                border: "1px solid #0284c7",
                borderRadius: "8px",
                padding: "7px 14px",
                fontWeight: "700",
                fontSize: "0.82rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                transition: "all 0.15s ease",
              }}
              title="تبديل اتجاه الورقة بين العرضي (Landscape) والطولي (Portrait)"
            >
              <span>{isLandscape ? "📄 اتجاه عرضي (Landscape)" : "📄 اتجاه طولي (Portrait)"}</span>
              <span style={{ fontSize: "0.72rem", background: "#0284c7", color: "#fff", padding: "1px 6px", borderRadius: "4px" }}>
                {isLandscape ? "موصى به" : "تبديل"}
              </span>
            </button>

            <button
              onClick={handlePrint}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                padding: "8px 18px",
                fontWeight: "800",
                fontSize: "0.88rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                boxShadow: "0 2px 8px rgba(220, 38, 38, 0.35)",
              }}
            >
              <span>🖨️</span>
              <span>{tx("طباعة المحضر (A4)", "Print Protocol (A4)")}</span>
            </button>
            <button
              onClick={onClose}
              style={{
                backgroundColor: "#334155",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                padding: "8px 14px",
                fontWeight: "700",
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              {tx("إغلاق", "Close")}
            </button>
          </div>
        </div>

        {/* Printable Area */}
        <div
          id="printable-disposal-protocol"
          dir={dir}
          style={{
            padding: isLandscape ? "18px 24px" : "16px 20px",
            overflowY: "auto",
            backgroundColor: "#ffffff",
            color: "#0f172a",
            fontFamily: "Tahoma, Arial, sans-serif",
            fontSize: isLandscape ? "11px" : "10px",
            lineHeight: 1.4,
            boxSizing: "border-box",
            width: "100%",
          }}
        >
          <style>{`
            @media print {
              .no-print { display: none !important; }
              body { background: #ffffff !important; margin: 0 !important; }
              #printable-disposal-protocol {
                padding: 4mm 6mm !important;
                width: 100% !important;
                max-width: 100% !important;
                box-sizing: border-box !important;
                font-size: ${isLandscape ? "10.5px" : "9.5px"} !important;
              }
              @page {
                size: ${isLandscape ? "A4 landscape" : "A4 portrait"};
                margin: 5mm;
              }
            }
          `}</style>

          {/* Official Document Border */}
          <div
            style={{
              border: "2px solid #0f172a",
              padding: "12px 14px",
              borderRadius: "8px",
              boxSizing: "border-box",
              width: "100%",
              overflow: "hidden",
            }}
          >
            {/* Header: Republic / Ministry / Central Blood Bank */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "2px double #0f172a",
                paddingBottom: "14px",
                marginBottom: "14px",
              }}
            >
              <div style={{ textAlign: isEn ? "left" : "right" }}>
                <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#1e293b" }}>
                  {tx("جمهورية مصر العربية", "Arab Republic of Egypt")}
                </div>
                <div style={{ fontWeight: "700", fontSize: "0.80rem", color: "#475569" }}>
                  {tx("وزارة الصحة والسكان - قطاع الرعاية العلاجية", "Ministry of Health & Population")}
                </div>
                <div style={{ fontWeight: "800", fontSize: "0.85rem", color: "#991b1b" }}>
                  {tx("الإدارة العامة لبنوك الدم المركزية والمستشفيات", "Central Blood Bank & Transfusion Services")}
                </div>
              </div>

              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    display: "inline-block",
                    padding: "6px 14px",
                    border: "2px solid #991b1b",
                    borderRadius: "8px",
                    backgroundColor: "#fef2f2",
                  }}
                >
                  <div style={{ fontWeight: "900", fontSize: "1.05rem", color: "#991b1b", letterSpacing: "0.5px" }}>
                    {tx("محضر إسقاط وإعدام تالف طبي وبيولوجي", "OFFICIAL MEDICAL DISPOSAL & WASTE PROTOCOL")}
                  </div>
                  <div style={{ fontSize: "0.72rem", fontWeight: "700", color: "#7f1d1d", marginTop: "2px" }}>
                    {tx("سجل ضبط ومراقبة الجودة والتخلص الآمن من النفايات الخطرة", "Biohazard Waste & Blood Safety Protocol")}
                  </div>
                </div>
              </div>

              <div style={{ textAlign: isEn ? "right" : "left", fontSize: "0.76rem" }}>
                <div><strong>{tx("رقم المحضر: ", "Protocol Ref: ")}</strong><span style={{ fontFamily: "monospace", color: "#991b1b", fontWeight: "800" }}>{protocolNumber}</span></div>
                <div><strong>{tx("تاريخ التحرير: ", "Date: ")}</strong>{formatDate(now)}</div>
                <div><strong>{tx("ساعة التحرير: ", "Time: ")}</strong>{now.toLocaleTimeString(isEn ? "en-US" : "ar-EG")}</div>
                <div>
                  <strong>{tx("القسم: ", "Dept: ")}</strong>
                  {departmentFilter === "DONATION"
                    ? tx("قسم التبرع وسحب الدم", "Donation Dept.")
                    : departmentFilter === "COMPONENTS"
                    ? tx("قسم المشتقات وفصل البلازما", "Components & Plasma Dept.")
                    : departmentFilter === "ISSUE"
                    ? tx("قسم الصرف والمطابقة السريرية", "Issuance Dept.")
                    : tx("جميع أقسام بنك الدم", "All Blood Bank Departments")}
                </div>
              </div>
            </div>

            {/* Official Legal / Medical Preamble */}
            <div
              style={{
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
                padding: "10px 14px",
                borderRadius: "6px",
                marginBottom: "14px",
                fontSize: "0.78rem",
                color: "#334155",
                lineHeight: 1.6,
                textAlign: "justify",
              }}
            >
              {tx(
                `بناءً على التعليمات الوزارية المنظمة لبنوك الدم ومعايير الجودة ومكافحة العدوى، اجتمعت اللجنة الطبية الفنية المكلفة بالإشراف على إعدام وتكهين أكياس الدم ومشتقاتها والتالف البيولوجي، وقامت بفحص وحصر الأكياس الموضحة بالجدول أدناه. وقد ثبت بيقين عدم صلاحيتها الطبية للنقل للمرضى للأسباب الموضحة قرين كل كيس، وجرى إتلافها وإسقاطها من العهدة والمخزون الحي وإحالتها لمنظومة التخلص الآمن من النفايات الطبية الخطرة.`,
                `In accordance with health regulations and biohazard safety standards, the appointed technical committee conducted an inspection and condemnation of the blood units and derivatives listed below. Having confirmed their medical disqualification for transfusion for the stated certified causes, these units have been permanently written off inventory and disposed of via certified biohazard waste procedures.`
              )}
            </div>

            {/* Statistical Summary Row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 1fr)",
                gap: "8px",
                marginBottom: "14px",
                textAlign: "center",
              }}
            >
              <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "6px 8px", backgroundColor: "#f1f5f9" }}>
                <div style={{ fontSize: "0.70rem", color: "#64748b", fontWeight: "700" }}>{tx("إجمالي الأكياس", "Total Bags")}</div>
                <div style={{ fontSize: "1.1rem", fontWeight: "900", color: "#0f172a" }}>{records.length}</div>
              </div>
              <div style={{ border: "1px solid #fecaca", borderRadius: "6px", padding: "6px 8px", backgroundColor: "#fef2f2" }}>
                <div style={{ fontSize: "0.70rem", color: "#991b1b", fontWeight: "700" }}>{tx("كرات دم حمراء (RBC)", "Packed RBCs")}</div>
                <div style={{ fontSize: "1.1rem", fontWeight: "900", color: "#dc2626" }}>{rbcCount}</div>
              </div>
              <div style={{ border: "1px solid #fed7aa", borderRadius: "6px", padding: "6px 8px", backgroundColor: "#fff7ed" }}>
                <div style={{ fontSize: "0.70rem", color: "#9a3412", fontWeight: "700" }}>{tx("بلازما وكرايو (FFP/Cryo)", "Plasma / Cryo")}</div>
                <div style={{ fontSize: "1.1rem", fontWeight: "900", color: "#ea580c" }}>{plasmaCount}</div>
              </div>
              <div style={{ border: "1px solid #fef08a", borderRadius: "6px", padding: "6px 8px", backgroundColor: "#fefce8" }}>
                <div style={{ fontSize: "0.70rem", color: "#854d0e", fontWeight: "700" }}>{tx("صفائح دموية (PLT)", "Platelets")}</div>
                <div style={{ fontSize: "1.1rem", fontWeight: "900", color: "#ca8a04" }}>{plateletsCount}</div>
              </div>
              <div style={{ border: "1px solid #e2e8f0", borderRadius: "6px", padding: "6px 8px", backgroundColor: "#f8fafc" }}>
                <div style={{ fontSize: "0.70rem", color: "#475569", fontWeight: "700" }}>{tx("مشتقات أخرى / كامل", "Whole/Other")}</div>
                <div style={{ fontSize: "1.1rem", fontWeight: "900", color: "#334155" }}>{otherCount}</div>
              </div>
            </div>

            {/* Table of Discarded Units - متناسق تماماً مع مقاس الصفحة بدون خروج */}
            <div style={{ width: "100%", overflow: "hidden", boxSizing: "border-box" }}>
              <table
                style={{
                  width: "100%",
                  tableLayout: "fixed",
                  borderCollapse: "collapse",
                  fontSize: isLandscape ? "0.72rem" : "0.66rem",
                  marginBottom: "12px",
                  boxSizing: "border-box",
                }}
              >
                <colgroup>
                  <col style={{ width: "4%" }} />
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "17%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "7%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "27%" }} />
                </colgroup>
                <thead>
                  <tr
                    style={{
                      backgroundColor: "#b91c1c",
                      color: "#ffffff",
                      textAlign: "center",
                    }}
                  >
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 2px", boxSizing: "border-box", overflow: "hidden" }}>#</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 3px", boxSizing: "border-box", overflow: "hidden" }}>{tx("تاريخ التبرع", "Donation Date")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 3px", boxSizing: "border-box", overflow: "hidden" }}>{tx("رقم الوحدة", "Unit #")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 3px", boxSizing: "border-box", overflow: "hidden" }}>{tx("رقم اللي", "Lot #")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 2px", boxSizing: "border-box", overflow: "hidden" }}>{tx("الفصيلة", "Group")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 3px", boxSizing: "border-box", overflow: "hidden" }}>{tx("نوع المشتق", "Component")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 3px", boxSizing: "border-box", overflow: "hidden" }}>{tx("تاريخ الصلاحية", "Expiry")}</th>
                    <th style={{ border: "1px solid #7f1d1d", padding: "6px 4px", boxSizing: "border-box", overflow: "hidden" }}>{tx("سبب الإعدام", "Disposal Reason")}</th>
                  </tr>
                </thead>
                <tbody>
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ border: "1px solid #cbd5e1", padding: "20px", textAlign: "center", color: "#64748b" }}>
                        {tx("لا توجد أكياس مدرجة في هذا المحضر", "No units listed in this protocol")}
                      </td>
                    </tr>
                  ) : (
                    records.map((r, index) => {
                      // تاريخ التبرع: من الكيس مباشرة أو من donationDate أو collectionDate
                      const donationDateVal = r.donationDate || r.collectionDate || r.receivedDate || null;
                      // رقم اللي: من lotNumber أو lineNo
                      const lotVal = r.lotNumber || r.lineNo || "—";
                      const cleanBag = (r.bagNumber || "—").replace(/^#/, "");

                      return (
                        <tr
                          key={r.id || index}
                          style={{
                            textAlign: "center",
                            backgroundColor: index % 2 === 0 ? "#ffffff" : "#fef2f2",
                            boxSizing: "border-box",
                          }}
                        >
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 2px", fontWeight: "700", color: "#64748b", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            {index + 1}
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 3px", color: "#475569", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div style={{ wordBreak: "break-word", whiteSpace: "normal" }}>
                              {donationDateVal ? formatDate(donationDateVal) : "—"}
                            </div>
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 3px", fontWeight: "900", color: "#0f172a", fontSize: isLandscape ? "0.74rem" : "0.68rem", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div style={{ wordBreak: "break-all", overflowWrap: "anywhere", whiteSpace: "normal", lineHeight: 1.2 }}>
                              {cleanBag}
                            </div>
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 3px", fontFamily: "monospace", fontSize: isLandscape ? "0.72rem" : "0.66rem", color: "#334155", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div style={{ wordBreak: "break-all", overflowWrap: "anywhere", whiteSpace: "normal" }}>
                              {lotVal}
                            </div>
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 2px", fontWeight: "900", color: "#be123c", fontSize: isLandscape ? "0.85rem" : "0.78rem", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            {r.bloodGroup || "—"}
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 3px", color: "#1e40af", fontWeight: "700", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div style={{ wordBreak: "break-word", whiteSpace: "normal", lineHeight: 1.2 }}>
                              {formatComponent(r.component)}
                            </div>
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 3px", color: "#dc2626", fontWeight: "700", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div style={{ wordBreak: "break-word", whiteSpace: "normal" }}>
                              {r.expiryDate ? formatDate(r.expiryDate) : "—"}
                            </div>
                          </td>
                          <td style={{ border: "1px solid #fca5a5", padding: "4px 6px", textAlign: isEn ? "left" : "right", color: "#991b1b", fontWeight: "600", boxSizing: "border-box", overflow: "hidden", verticalAlign: "middle" }}>
                            <div
                              dir={dir}
                              style={{
                                width: "100%",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                display: "-webkit-box",
                                WebkitLineClamp: isLandscape ? 2 : 3,
                                WebkitBoxOrient: "vertical",
                                wordBreak: "break-word",
                                overflowWrap: "anywhere",
                                whiteSpace: "normal",
                                lineHeight: 1.25,
                                fontSize: isLandscape ? "0.70rem" : "0.64rem",
                                maxHeight: isLandscape ? "2.6em" : "3.8em",
                              }}
                              title={translateText(r.reason || r.notes || tx("إتلاف طبي لانتهاء الصلاحية", "Expired unit"))}
                            >
                              {translateText(r.reason || r.notes || tx("إتلاف طبي لانتهاء الصلاحية", "Expired unit"))}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Environmental & Legal Compliance Declaration */}
            <div
              style={{
                border: "1px solid #cbd5e1",
                padding: "8px 12px",
                borderRadius: "6px",
                marginBottom: "20px",
                fontSize: "0.72rem",
                color: "#475569",
                backgroundColor: "#f8fafc",
                lineHeight: 1.5,
              }}
            >
              <strong>{tx("إقرار بيئي وصحي: ", "Health & Environmental Declaration: ")}</strong>
              {tx(
                "نقر نحن الموقعين أدناه بأنه تم عزل كافة الأكياس التالفة المذكورة أعلاه ووضعها داخل أكياس النفايات الطبية الحمراء الخطرة وتوثيق أوزانها وتطهير الأسطح، وتسليمها لإدارة النفايات الطبية والمحرقة المعتمدة طبقاً لقانون البيئة ومعايير مكافحة العدوى.",
                "The undersigned hereby certify that all condemned units listed above were isolated in designated biohazard containers, weighed, recorded, and transferred to the certified medical waste incineration facility in strict accordance with environmental and infection control laws."
              )}
            </div>

            {/* Official Committee Signatures Section */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: "16px",
                marginTop: "20px",
                paddingTop: "12px",
                borderTop: "1.5px solid #0f172a",
                textAlign: "center",
              }}
            >
              {/* Member 1: Blood Bank Specialist */}
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontWeight: "800", fontSize: "0.82rem", color: "#0f172a" }}>
                  {tx("أخصائي / فني بنك الدم القائم بالإعدام", "Blood Bank Specialist")}
                </span>
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
                  {tx("القائم بالفحص والحصر الفني", "Technical Inspection & Execution")}
                </span>
                <div style={{ marginTop: "25px", borderBottom: "1px dotted #94a3b8", width: "80%", margin: "25px auto 4px" }} />
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>{tx("الاسم والتوقيع", "Name & Signature")}</span>
              </div>

              {/* Member 2: Infection Control & Quality Officer */}
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontWeight: "800", fontSize: "0.82rem", color: "#0f172a" }}>
                  {tx("مسؤول مكافحة العدوى والجودة", "Infection Control & Quality Officer")}
                </span>
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
                  {tx("المطابقة مع معايير السلامة البيولوجية", "Biohazard Protocol Compliance")}
                </span>
                <div style={{ marginTop: "25px", borderBottom: "1px dotted #94a3b8", width: "80%", margin: "25px auto 4px" }} />
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>{tx("الاسم والتوقيع", "Name & Signature")}</span>
              </div>

              {/* Member 3: Blood Bank Director */}
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontWeight: "800", fontSize: "0.82rem", color: "#0f172a" }}>
                  {tx("يعتمد: مدير بنك الدم والخدمات الطبية", "Approved: Blood Bank Medical Director")}
                </span>
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
                  {tx("الاعتماد النهائي وإسقاط العهدة", "Final Approval & Inventory Write-off")}
                </span>
                <div style={{ marginTop: "25px", borderBottom: "1px dotted #94a3b8", width: "80%", margin: "25px auto 4px" }} />
                <span style={{ fontSize: "0.72rem", color: "#64748b" }}>{tx("الختم والتوقيع الرسمي", "Official Seal & Signature")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
