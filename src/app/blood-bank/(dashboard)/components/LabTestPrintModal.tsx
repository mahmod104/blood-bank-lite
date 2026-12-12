"use client";

import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface LabTestPrintModalProps {
  test: any;
  onClose: () => void;
}

export default function LabTestPrintModal({ test, onClose }: LabTestPrintModalProps) {
  const { isEn, tx, formatDate, formatDateTime, formatBloodGroup, translateText } = useBloodBankLanguage();

  if (!test) return null;

  const handlePrint = () => {
    window.print();
  };

  const isCoombsDirectPos = test.hasCoombsDirect && test.coombsDirect === "POSITIVE";
  const isCoombsIndirectPos = test.hasCoombsIndirect && test.coombsIndirect === "POSITIVE";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        backdropFilter: "blur(4px)",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          width: "100%",
          maxWidth: "850px",
          maxHeight: "94vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          overflow: "hidden",
        }}
      >
        {/* Controls Bar (Hidden during print) */}
        <div
          className="no-print"
          style={{
            padding: "12px 20px",
            background: "#f8fafc",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>🖨️</span>
            <span style={{ fontWeight: "800", fontSize: "0.92rem", color: "#0f172a" }}>
              {tx("معاينة وطباعة تقرير تحاليل بنك الدم والمناعة", "Blood Bank & Immunohematology Lab Report")}
            </span>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button
              onClick={handlePrint}
              style={{
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                color: "#ffffff",
                border: "none",
                padding: "6px 16px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.82rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 2px 6px rgba(5, 150, 105, 0.3)",
              }}
            >
              <span>🖨️</span>
              <span>{tx("طباعة التقرير (Print A4)", "Print Report (A4)")}</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                color: "#64748b",
                padding: "6px 14px",
                borderRadius: "8px",
                fontWeight: "700",
                fontSize: "0.82rem",
                cursor: "pointer",
              }}
            >
              {tx("إغلاق", "Close")}
            </button>
          </div>
        </div>

        {/* Printable Paper Area */}
        <div
          style={{
            padding: "28px 36px",
            overflowY: "auto",
            flex: 1,
            background: "#ffffff",
            color: "#0f172a",
            fontFamily: "'Segoe UI', Tahoma, Arial, sans-serif",
            direction: isEn ? "ltr" : "rtl",
          }}
          className="printable-report"
        >
          {/* Header */}
          <div style={{ borderBottom: "2px solid #0f172a", paddingBottom: "12px", marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: "900", fontSize: "1.1rem", color: "#1e293b" }}>
                  {tx("جمهورية مصر العربية - وزارة الصحة والسكان", "Arab Republic of Egypt - Ministry of Health")}
                </div>
                <div style={{ fontWeight: "800", fontSize: "0.95rem", color: "#be123c", marginTop: "2px" }}>
                  {tx("الإدارة العامة لبنوك الدم المركزية والمشتقات", "General Administration of Blood Banks & Components")}
                </div>
                <div style={{ fontSize: "0.80rem", color: "#475569", marginTop: "2px" }}>
                  {tx("المعمل المركزي لأمراض الدم والمناعة وسيرولوجي النقل", "Central Immunohematology & Transfusion Serology Lab")}
                </div>
              </div>

              <div style={{ textAlign: isEn ? "right" : "left" }}>
                <div style={{ display: "inline-block", padding: "4px 10px", background: "#f1f5f9", borderRadius: "6px", border: "1px solid #cbd5e1", fontWeight: "900", fontSize: "0.86rem", color: "#0f172a" }}>
                  {test.testNumber}
                </div>
                <div style={{ fontSize: "0.74rem", color: "#64748b", marginTop: "4px" }}>
                  {tx("تاريخ الفحص:", "Date:")} {formatDate(test.testDate || test.createdAt)}
                </div>
                <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
                  {tx("وقت التحرير:", "Time:")} {new Date(test.testDate || test.createdAt).toLocaleTimeString(isEn ? "en-US" : "ar-EG")}
                </div>
              </div>
            </div>

            <div style={{ textAlign: "center", marginTop: "12px" }}>
              <div
                style={{
                  display: "inline-block",
                  padding: "5px 20px",
                  borderRadius: "20px",
                  background: "#fee2e2",
                  color: "#991b1b",
                  fontWeight: "900",
                  fontSize: "1.05rem",
                  letterSpacing: "0.5px",
                  border: "1px solid #fecaca",
                }}
              >
                {tx("تقرير الفحوصات المعملية والمناعية لبنك الدم", "BLOOD BANK IMMUNOHEMATOLOGY REPORT")}
              </div>
            </div>
          </div>

          {/* Patient Information Box */}
          <div
            style={{
              background: "#f8fafc",
              border: "1.5px solid #e2e8f0",
              borderRadius: "10px",
              padding: "12px 16px",
              marginBottom: "18px",
            }}
          >
            <div style={{ fontWeight: "800", fontSize: "0.82rem", color: "#334155", marginBottom: "8px", borderBottom: "1px dashed #cbd5e1", paddingBottom: "4px" }}>
              📋 {tx("بيانات المريض / العينة (Patient & Specimen Demographics)", "Patient & Specimen Demographics")}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px", fontSize: "0.82rem" }}>
              <div>
                <span style={{ color: "#64748b" }}>{tx("اسم المريض:", "Patient Name:")}</span>{" "}
                <strong style={{ color: "#0f172a", fontSize: "0.88rem" }}>{test.patientName}</strong>
              </div>
              <div>
                <span style={{ color: "#64748b" }}>{tx("الرقم الطبي (MRN):", "Medical Rec. No:")}</span>{" "}
                <strong>{test.medicalRecordNo || "—"}</strong>
              </div>
              <div>
                <span style={{ color: "#64748b" }}>{tx("الرقم القومي:", "National ID:")}</span>{" "}
                <strong>{test.nationalId || "—"}</strong>
              </div>

              <div>
                <span style={{ color: "#64748b" }}>{tx("السن / النوع:", "Age / Gender:")}</span>{" "}
                <strong>
                  {test.patientAge ? `${test.patientAge} ${tx("سنة", "Yrs")}` : "—"} / {translateText(test.patientGender) || "—"}
                </strong>
              </div>
              <div>
                <span style={{ color: "#64748b" }}>{tx("القسم / المستشفى:", "Ward / Location:")}</span>{" "}
                <strong>{translateText(test.hospitalLocation) || "القسم الداخلي"}</strong>
              </div>
              <div>
                <span style={{ color: "#64748b" }}>{tx("الطبيب المعالج:", "Attending MD:")}</span>{" "}
                <strong>{translateText(test.doctorName) || "—"}</strong>
              </div>
            </div>
          </div>

          {/* Test Results Table */}
          <div style={{ marginBottom: "20px" }}>
            <div style={{ fontWeight: "800", fontSize: "0.88rem", color: "#0f172a", marginBottom: "8px" }}>
              🔬 {tx("نتائج الفحوصات المعملية المعتمدة (Authorized Test Results)", "Authorized Test Results")}
            </div>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.82rem",
                border: "1.5px solid #0f172a",
              }}
            >
              <thead>
                <tr style={{ background: "#0f172a", color: "#ffffff", textAlign: "center" }}>
                  <th style={{ padding: "8px 10px", border: "1px solid #334155", width: "40px" }}>#</th>
                  <th style={{ padding: "8px 12px", border: "1px solid #334155", textAlign: isEn ? "left" : "right" }}>
                    {tx("اسم التحليل الطبي (Investigation / Test Name)", "Investigation / Test Name")}
                  </th>
                  <th style={{ padding: "8px 12px", border: "1px solid #334155", width: "160px" }}>
                    {tx("النتيجة المعتمدة (Result)", "Result")}
                  </th>
                  <th style={{ padding: "8px 12px", border: "1px solid #334155", width: "140px" }}>
                    {tx("القيمة المرجعية (Normal / Ref)", "Normal / Ref")}
                  </th>
                  <th style={{ padding: "8px 12px", border: "1px solid #334155", width: "130px" }}>
                    {tx("المنهجية (Method)", "Method")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* 1. Blood Grouping */}
                {test.hasBloodGroupTest && (
                  <tr style={{ borderBottom: "1px solid #cbd5e1" }}>
                    <td style={{ padding: "10px", textAlign: "center", border: "1px solid #cbd5e1", fontWeight: "700" }}>1</td>
                    <td style={{ padding: "10px 12px", border: "1px solid #cbd5e1" }}>
                      <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.86rem" }}>
                        {tx("فصيلة الدم وعامل ريسوس", "Blood Group & Rh Factor")}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                        ABO & Rh (D) Forward & Reverse Grouping
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "4px 12px",
                          borderRadius: "6px",
                          background: "#be123c",
                          color: "#ffffff",
                          fontWeight: "900",
                          fontSize: "1rem",
                          letterSpacing: "1px",
                        }}
                      >
                        {test.bloodGroup ? formatBloodGroup(test.bloodGroup) : "—"}
                      </span>
                      <div style={{ fontSize: "0.72rem", color: "#475569", marginTop: "3px", fontWeight: "700" }}>
                        {test.rhFactor === "POSITIVE" ? tx("موجب (+ve)", "Rh (D) Positive") : test.rhFactor === "NEGATIVE" ? tx("سالب (-ve)", "Rh (D) Negative") : ""}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#64748b", fontSize: "0.76rem" }}>
                      {tx("معيار سريري مطابق", "Patient Standard")}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#475569", fontSize: "0.74rem" }}>
                      Column / Tube
                    </td>
                  </tr>
                )}

                {/* 2. Coombs Direct (DAT) */}
                {test.hasCoombsDirect && (
                  <tr style={{ borderBottom: "1px solid #cbd5e1", background: isCoombsDirectPos ? "#fff1f2" : "#ffffff" }}>
                    <td style={{ padding: "10px", textAlign: "center", border: "1px solid #cbd5e1", fontWeight: "700" }}>
                      {test.hasBloodGroupTest ? "2" : "1"}
                    </td>
                    <td style={{ padding: "10px 12px", border: "1px solid #cbd5e1" }}>
                      <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.86rem" }}>
                        {tx("فحص كومبس المباشر (Comb's Direct)", "Direct Coombs Test (DAT)")}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                        Direct Antiglobulin Test (Anti-IgG & Anti-C3d on In-Vivo Sensitized RBCs)
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1" }}>
                      {test.coombsDirect === "POSITIVE" ? (
                        <div
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            background: "#ef4444",
                            color: "#ffffff",
                            fontWeight: "900",
                            fontSize: "0.88rem",
                          }}
                        >
                          ⚠️ {tx("إيجابي (POSITIVE)", "POSITIVE (+ve)")}
                        </div>
                      ) : (
                        <div
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            background: "#10b981",
                            color: "#ffffff",
                            fontWeight: "900",
                            fontSize: "0.88rem",
                          }}
                        >
                          ✓ {tx("سلبي (NEGATIVE)", "NEGATIVE (-ve)")}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#059669", fontWeight: "700", fontSize: "0.78rem" }}>
                      {tx("سلبي (Negative)", "Negative")}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#475569", fontSize: "0.74rem" }}>
                      Gel Card (AHG)
                    </td>
                  </tr>
                )}

                {/* 3. Coombs Indirect (IAT) */}
                {test.hasCoombsIndirect && (
                  <tr style={{ borderBottom: "1px solid #cbd5e1", background: isCoombsIndirectPos ? "#fff1f2" : "#ffffff" }}>
                    <td style={{ padding: "10px", textAlign: "center", border: "1px solid #cbd5e1", fontWeight: "700" }}>
                      {(test.hasBloodGroupTest ? 1 : 0) + (test.hasCoombsDirect ? 1 : 0) + 1}
                    </td>
                    <td style={{ padding: "10px 12px", border: "1px solid #cbd5e1" }}>
                      <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.86rem" }}>
                        {tx("فحص كومبس غير المباشر (Comb's Indirect)", "Indirect Coombs Test (IAT)")}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                        Indirect Antiglobulin Test (Serum Irregular / Atypical Antibody Screening)
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1" }}>
                      {test.coombsIndirect === "POSITIVE" ? (
                        <div
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            background: "#ef4444",
                            color: "#ffffff",
                            fontWeight: "900",
                            fontSize: "0.88rem",
                          }}
                        >
                          ⚠️ {tx("إيجابي (POSITIVE)", "POSITIVE (+ve)")}
                        </div>
                      ) : (
                        <div
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            background: "#10b981",
                            color: "#ffffff",
                            fontWeight: "900",
                            fontSize: "0.88rem",
                          }}
                        >
                          ✓ {tx("سلبي (NEGATIVE)", "NEGATIVE (-ve)")}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#059669", fontWeight: "700", fontSize: "0.78rem" }}>
                      {tx("سلبي (Negative)", "Negative")}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#475569", fontSize: "0.74rem" }}>
                      3-Cell Panel (AHG)
                    </td>
                  </tr>
                )}

                {/* 4. Viral Screening */}
                {test.hasViralScreen && (
                  <>
                    {[
                      { label: "HCV Ab (Hepatitis C)", val: test.hcvAb },
                      { label: "HBsAg (Hepatitis B Surface Ag)", val: test.hbsAg },
                      { label: "HIV Ag/Ab Reaction", val: test.hivAgAb },
                      { label: "Syphilis (TPHA & VDRL)", val: test.syphilisAb },
                    ].map((v, idx) => (
                      <tr key={v.label} style={{ borderBottom: "1px solid #cbd5e1", background: v.val === "POSITIVE" ? "#fff1f2" : "#ffffff" }}>
                        <td style={{ padding: "10px", textAlign: "center", border: "1px solid #cbd5e1", fontWeight: "700" }}>
                          {(test.hasBloodGroupTest ? 1 : 0) + (test.hasCoombsDirect ? 1 : 0) + (test.hasCoombsIndirect ? 1 : 0) + idx + 1}
                        </td>
                        <td style={{ padding: "10px 12px", border: "1px solid #cbd5e1" }}>
                          <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.86rem" }}>{v.label}</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{tx("فحص السلامة الفيروسية للمريض", "Patient Viral Marker Screening")}</div>
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1" }}>
                          <div
                            style={{
                              display: "inline-block",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              background: v.val === "POSITIVE" ? "#ef4444" : "#10b981",
                              color: "#ffffff",
                              fontWeight: "900",
                              fontSize: "0.86rem",
                            }}
                          >
                            {v.val === "POSITIVE" ? `⚠️ ${tx("إيجابي (POSITIVE)", "POSITIVE (+ve)")}` : `✓ ${tx("سلبي (NEGATIVE)", "NEGATIVE (-ve)")}`}
                          </div>
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#059669", fontWeight: "700", fontSize: "0.78rem" }}>
                          {tx("سلبي (Non-Reactive)", "Non-Reactive")}
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#475569", fontSize: "0.74rem" }}>
                          ELISA / Chemiluminescence
                        </td>
                      </tr>
                    ))}
                  </>
                )}

                {/* 5. Antibodies Screening */}
                {test.hasAntibodyScreen && (
                  <tr style={{ borderBottom: "1px solid #cbd5e1", background: test.antibodyScreen === "POSITIVE" ? "#fff1f2" : "#ffffff" }}>
                    <td style={{ padding: "10px", textAlign: "center", border: "1px solid #cbd5e1", fontWeight: "700" }}>
                      {(test.hasBloodGroupTest ? 1 : 0) + (test.hasCoombsDirect ? 1 : 0) + (test.hasCoombsIndirect ? 1 : 0) + (test.hasViralScreen ? 4 : 0) + 1}
                    </td>
                    <td style={{ padding: "10px 12px", border: "1px solid #cbd5e1" }}>
                      <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "0.86rem" }}>
                        {tx("تحاليل الأجسام المضادة (Antibodies)", "Antibodies Screening & Identification")}
                      </div>
                      {test.antibodyDetails && (
                        <div style={{ fontSize: "0.74rem", color: "#7e22ce", fontWeight: "700" }}>{test.antibodyDetails}</div>
                      )}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1" }}>
                      <div
                        style={{
                          display: "inline-block",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          background: test.antibodyScreen === "POSITIVE" ? "#ef4444" : "#10b981",
                          color: "#ffffff",
                          fontWeight: "900",
                          fontSize: "0.86rem",
                        }}
                      >
                        {test.antibodyScreen === "POSITIVE" ? `⚠️ ${tx("إيجابي (POSITIVE)", "POSITIVE (+ve)")}` : `✓ ${tx("سلبي (NEGATIVE)", "NEGATIVE (-ve)")}`}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#059669", fontWeight: "700", fontSize: "0.78rem" }}>
                      {tx("سلبي (Negative)", "Negative")}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "center", border: "1px solid #cbd5e1", color: "#475569", fontSize: "0.74rem" }}>
                      Antibody Panel
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Clinical Interpretation Banner */}
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              background: (isCoombsDirectPos || isCoombsIndirectPos) ? "#fff7ed" : "#f0fdf4",
              border: `1.5px solid ${(isCoombsDirectPos || isCoombsIndirectPos) ? "#fdba74" : "#bbf7d0"}`,
              marginBottom: "20px",
              fontSize: "0.78rem",
            }}
          >
            <div style={{ fontWeight: "800", color: (isCoombsDirectPos || isCoombsIndirectPos) ? "#c2410c" : "#166534", marginBottom: "3px" }}>
              💡 {tx("التفسير الطبي والإرشادات السريرية (Clinical Commentary):", "Clinical Commentary & Transfusion Advisory:")}
            </div>
            <div style={{ color: "#334155", lineHeight: "1.5" }}>
              {isCoombsDirectPos && (
                <div>
                  &bull; <strong>{tx("تنبيه كومبس مباشر إيجابي (Positive DAT):", "Positive DAT Alert:")}</strong>{" "}
                  {tx("يدل على وجود أجسام مضادة أو متممات مرتبطة بسطح كريات الدم الحمراء للمريض (يُرجى المتابعة السريرية لاستبعاد تحلل الدم المناعي الذاتي AIHA أو تفاعلات نقل الدم السابقة).", "Indicates in-vivo sensitization of patient red cells with IgG or complement (correlate clinically for AIHA, drug-induced hemolysis, or delayed transfusion reaction).")}
                </div>
              )}
              {isCoombsIndirectPos && (
                <div>
                  &bull; <strong>{tx("تنبيه كومبس غير مباشر إيجابي (Positive IAT):", "Positive IAT Alert:")}</strong>{" "}
                  {tx("يدل على وجود أجسام مضادة غير متوقعة في مصل المريض. يجب إجراء فحص التوافق المطول (Full Cross-match at 37°C / AHG) وتحديد هوية الأجسام المضادة (Antibody Identification Panel) قبل نقل الدم.", "Indicates unexpected irregular antibodies in patient serum. Extended 37°C/AHG cross-match and antibody identification panel required before red cell transfusion.")}
                </div>
              )}
              {!isCoombsDirectPos && !isCoombsIndirectPos && (
                <div>
                  {tx("الفحوصات المناعية طبيعية (Negative Coombs). العينة صالحة للمطابقة السريرية الروتينية وفقاً لبروتوكول بنك الدم المعتمد.", "Negative Coombs findings. Patient sample is compatible with standard transfusion matching protocols.")}
                </div>
              )}
              {test.notes && (
                <div style={{ marginTop: "4px", color: "#1e293b" }}>
                  <strong>{tx("ملاحظات الفاحص:", "Examiner Notes:")}</strong> {test.notes}
                </div>
              )}
            </div>
          </div>

          {/* Signatures */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", marginTop: "24px", paddingTop: "12px", borderTop: "1px solid #cbd5e1", textAlign: "center", fontSize: "0.78rem" }}>
            <div>
              <div style={{ color: "#64748b", fontWeight: "700" }}>{tx("فني / كيميائي المعمل القائم بالفحص", "Laboratory Specialist / Performed By")}</div>
              <div style={{ fontWeight: "800", color: "#0f172a", marginTop: "28px" }}>
                {test.testedBy || tx("أخصائي تحاليل بنك الدم", "Blood Bank Specialist")}
              </div>
            </div>

            <div>
              <div style={{ color: "#64748b", fontWeight: "700" }}>{tx("مسؤول توكيد وضبط الجودة", "Quality Assurance Supervisor")}</div>
              <div style={{ fontWeight: "800", color: "#0f172a", marginTop: "28px" }}>
                {test.verifiedBy || tx("د. استشاري الجودة والمناعة", "QA Medical Director")}
              </div>
            </div>

            <div>
              <div style={{ color: "#64748b", fontWeight: "700" }}>{tx("اعتماد: مدير بنك الدم والخدمات الطبية", "Approved By: Medical Director")}</div>
              <div style={{ fontWeight: "800", color: "#0f172a", marginTop: "28px" }}>
                {tx("خاتم وإمضاء الإدارة الطبية", "Official Blood Bank Stamp & Signature")}
              </div>
            </div>
          </div>

          {/* Verification Barcode / Footer */}
          <div style={{ marginTop: "20px", textAlign: "center", fontSize: "0.68rem", color: "#94a3b8", borderTop: "1px dashed #e2e8f0", paddingTop: "8px" }}>
            {tx("وثيقة فحص مخبري رسمية صادرة عن منظومة بنك الدم المميكنة — كود التحقق الرقمي:", "Official laboratory certificate generated by automated Blood Bank ERP — Verification Code:")} {test.testNumber}
          </div>
        </div>
      </div>
    </div>
  );
}
