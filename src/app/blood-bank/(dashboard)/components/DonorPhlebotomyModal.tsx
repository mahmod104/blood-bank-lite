"use client";

import React, { useState, useEffect } from "react";
import { recordDonorPhlebotomy, getNextSequentialBagNumber } from "@/actions/bloodBankActions";
import { getPreferredEmployeeName } from "@/lib/auditHelpers";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface DonorPhlebotomyModalProps {
  donor: any;
  defaultChemistName?: string;
  onClose: () => void;
  onSuccess: (unit: any, message: string) => void;
}

export default function DonorPhlebotomyModal({
  donor,
  defaultChemistName,
  onClose,
  onSuccess,
}: DonorPhlebotomyModalProps) {
  const { tx, isEn } = useBloodBankLanguage();
  const [loading, setLoading] = useState(false);
  const [loadingSeq, setLoadingSeq] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bagNumber, setBagNumber] = useState("");
  const [lineNo, setLineNo] = useState("");
  const [bagType, setBagType] = useState(isEn ? "Triple Bag SAGM (450ml)" : "كيس ثلاثي SAGM (Triple Bag - 450ml)");
  const [volumeMl, setVolumeMl] = useState(450);
  const [chemistName, setChemistName] = useState(
    getPreferredEmployeeName(defaultChemistName, isEn ? "Phlebotomy Tech" : "فني سحب التبرع")
  );
  const [notes, setNotes] = useState("");

  // جلب الرقم المتتابع التالي تلقائياً من الخادم (Serial Sequence)
  useEffect(() => {
    let active = true;
    getNextSequentialBagNumber()
      .then((seq) => {
        if (active && seq) {
          setBagNumber(seq);
          setLoadingSeq(false);
        }
      })
      .catch(() => {
        if (active) {
          setBagNumber(`DN-${new Date().getFullYear()}-0001`);
          setLoadingSeq(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bagNumber.trim()) {
      setError(tx("يرجى إدخال رقم كيس الدم.", "Please enter blood bag number."));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await recordDonorPhlebotomy({
        donorId: donor.id,
        bagNumber: bagNumber.trim(),
        lineNo: lineNo.trim(),
        bagType,
        volumeMl: Number(volumeMl) || 450,
        chemistName,
        notes,
      });

      if (res.success && res.data) {
        onSuccess(
          res.data,
          res.message || tx("تم تسجيل سحب الكيس بنجاح وتحويله للمعمل!", "Bag phlebotomy recorded successfully and transferred to lab!")
        );
        onClose();
      } else {
        setError(res.error || tx("تعذر تسجيل سحب الكيس.", "Failed to record blood collection."));
      }
    } catch (err: any) {
      setError(err.message || tx("حدث خطأ غير متوقع أثناء الحفظ.", "Unexpected error occurred during save."));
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
          maxWidth: "600px",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 50px -12px rgba(0,0,0,0.3)",
          border: "2px solid #be123c",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #881337 0%, #be123c 100%)",
            color: "white",
            padding: "18px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.5rem" }}>💉</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800" }}>
                {tx("سحب كيس دم جديد من المتبرع", "Draw New Blood Bag from Donor")}
              </h3>
              <small style={{ color: "#fecdd3", fontSize: "0.75rem" }}>
                {tx(
                  tx("توثيق عملية السحب والتحويل المباشر لقسم المشتقات والمعمل", "Document collection process and direct transfer to components & lab department"),
                  "Document phlebotomy and direct transfer to components & serology lab"
                )}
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

        {/* Donor Summary Card */}
        <div style={{ backgroundColor: "#fdf2f8", padding: "14px 24px", borderBottom: "1px solid #fbcfe8", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontWeight: "800", color: "#9f1239", fontSize: "0.95rem" }}>
              {donor?.name}
            </div>
            <small style={{ color: "#831843", fontSize: "0.76rem" }}>
              {tx("كود المتبرع:", "Donor Code:")} <strong>{donor?.donorCode}</strong> &bull; {tx("الرقم القومي:", "National ID:")} {donor?.nationalId || "—"} &bull; {tx("مرات التبرع السابقة:", "Previous Donations:")} {donor?.donationCount || 0}
            </small>
          </div>
          <span style={{ backgroundColor: "#be123c", color: "white", padding: "3px 10px", borderRadius: "12px", fontSize: "0.75rem", fontWeight: "800" }}>
            {tx("متبرع مؤهل", "Eligible Donor")}
          </span>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "16px" }}>
          {error && (
            <div style={{ backgroundColor: "#fee2e2", border: "1px solid #ef4444", color: "#b91c1c", padding: "10px 14px", borderRadius: "8px", fontSize: "0.85rem" }}>
              {error}
            </div>
          )}

          {/* Medical Notice */}
          <div
            style={{
              backgroundColor: "#fef3c7",
              border: "1px solid #f59e0b",
              color: "#92400e",
              padding: "10px 14px",
              borderRadius: "10px",
              fontSize: "0.82rem",
              lineHeight: "1.5",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "1.2rem" }}>🧪</span>
            <div>
              <strong>{tx("تنبيه طبي معتمد:", "Official Medical Notice:")}</strong>{" "}
              {tx(
                tx("فصيلة الدم الحالية للكيس تُسجل تلقائياً قيد الفحص المعملي (PENDING) تحت الحجر المخبري، ولا يتم اعتماد الفصيلة إلا بعد فحص الأنابيب في قسم المشتقات والمعمل.", "Current unit blood group is automatically set to PENDING under lab quarantine until tube testing is verified in components & lab."),
                "Current blood group of the bag is set to \"PENDING\" quarantine, and is only accredited after laboratory testing in the components department."
              )}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: "700", color: "#334155" }}>
                  {tx("رقم الكيس (Donation Bag No) *", "Donation Bag No *")}
                </label>
                <span style={{ fontSize: "0.70rem", background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "1px 6px", borderRadius: "4px", fontWeight: "700" }}>
                  {loadingSeq ? tx("جاري التوليد...", "Generating...") : "متتابع Serial ✨"}
                </span>
              </div>
              <input
                type="text"
                required
                readOnly
                value={bagNumber}
                placeholder={loadingSeq ? tx("جاري سحب الرقم المتتابع...", "Loading sequence...") : tx("مثال: DN-2026-0001", "e.g. DN-2026-0001")}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1.5px solid #be123c",
                  fontSize: "0.88rem",
                  fontWeight: "800",
                  backgroundColor: "#f8fafc",
                  color: "#9f1239",
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "800", color: "#9f1239", marginBottom: "4px" }}>
                🏷️ {tx("رقم التيوب / خط الكيس (Line Number) *", "Line Number (Tube No.) *")}
              </label>
              <input
                type="text"
                value={lineNo}
                onChange={(e) => setLineNo(e.target.value)}
                placeholder={tx("الرقم المطبوع على خراطيم الكيس (مثال: 748291)", "Tubing engraved number (e.g. 748291)")}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "2px solid #f43f5e",
                  background: "#fff1f2",
                  fontSize: "0.88rem",
                  fontWeight: "700",
                  color: "#881337",
                }}
              />
              <small style={{ display: "block", color: "#64748b", fontSize: "0.72rem", marginTop: "3px" }}>
                {tx(
                  tx("* الرقم المطبوع على تيوب الكيس - مرجع إلزامي للاستدلال على المتبرع عند تلف الباركود", "* Number printed on bag tube - mandatory donor reference in case of damaged barcode"),
                  "* Tube number engraved on bag - mandatory fallback reference if barcode is damaged"
                )}
              </small>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                {tx("نوع كيس التبرع المسحوب *", "Donation Bag Type *")}
              </label>
              <select
                value={bagType}
                onChange={(e) => setBagType(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "0.85rem",
                  fontWeight: "600",
                }}
              >
                <option value={isEn ? "Triple Bag SAGM (450ml)" : "كيس ثلاثي SAGM (Triple Bag - 450ml)"}>
                  {tx("كيس ثلاثي SAGM (فصل RBCs + FFP + كرايو)", "Triple Bag SAGM (RBCs + FFP + Cryo)")}
                </option>
                <option value={isEn ? "Quadruple Bag (450ml)" : "كيس رباعي كامل (Quadruple Bag - 450ml)"}>
                  {tx("كيس رباعي كامل (فصل صفائح + RBCs + بلازما)", "Quadruple Bag (Platelets + RBCs + Plasma)")}
                </option>
                <option value={isEn ? "Double Bag CPDA (450ml)" : "كيس ثنائي CPDA (Double Bag - 450ml)"}>
                  {tx("كيس ثنائي CPDA (فصل دم مكدس + بلازما)", "Double Bag CPDA (PRBCs + Plasma)")}
                </option>
                <option value={isEn ? "Single Bag Whole Blood (450ml)" : "كيس مفرد دم كامل (Single Bag - 450ml)"}>
                  {tx("كيس مفرد دم كامل (Whole Blood)", "Single Bag (Whole Blood)")}
                </option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                {tx("الحجم المسحوب (ml)", "Drawn Volume (ml)")}
              </label>
              <input
                type="number"
                value={volumeMl}
                onChange={(e) => setVolumeMl(Number(e.target.value) || 450)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "0.88rem",
                  fontWeight: "700",
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
              {tx("أخصائي / فني السحب المسؤول", "Phlebotomist / Tech In Charge")}
            </label>
            <input
              type="text"
              value={chemistName}
              onChange={(e) => setChemistName(e.target.value)}
              placeholder={tx("اسم فني سحب العينات", "Technician name")}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.85rem",
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
              {tx("ملاحظات الفحص الإكلينيكي والسحب", "Clinical Examination & Phlebotomy Notes")}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tx("الهيموجلوبين، الضغط، مكان الوريد، أو أية ملاحظات أثناء التبرع...", "Hb, BP, vein site, or donor notes...")}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.82rem",
                resize: "vertical",
              }}
            />
          </div>

          {/* Buttons */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px", borderTop: "1px solid #f1f5f9", paddingTop: "14px" }}>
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
            >
              {tx("إلغاء", "Cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{
                background: "linear-gradient(135deg, #be123c 0%, #9f1239 100%)",
                border: "none",
                padding: "8px 24px",
                borderRadius: "8px",
                color: "#ffffff",
                fontWeight: "800",
                fontSize: "0.88rem",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(190, 18, 60, 0.35)",
              }}
            >
              {loading ? tx("جاري الحفظ...", "Saving...") : tx("تأكيد السحب وإرسال الكيس للمشتقات 💉", "Confirm Collection & Send to Components 💉")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
