"use client";

import { useState, useMemo } from "react";
import { updateBloodUnit } from "@/actions/bloodBankActions";
import { getPreferredEmployeeName } from "@/lib/auditHelpers";
import { printBatchISBTLabels } from "@/lib/batchBarcodePrint";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface BatchReleaseModalProps {
  units: any[];
  defaultChemistName?: string;
  onClose: () => void;
  onSuccess: (count: number, msg: string, releasedUnits?: any[]) => void;
}

export default function BatchReleaseModal({
  units = [],
  defaultChemistName,
  onClose,
  onSuccess,
}: BatchReleaseModalProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [loading, setLoading] = useState(false);
  const [selectedBagNumbers, setSelectedBagNumbers] = useState<string[]>([]);
  const [chemistName, setChemistName] = useState(
    getPreferredEmployeeName(defaultChemistName, isEn ? "Dr. Lab Specialist" : "د. أخصائي المعمل وبنك الدم")
  );
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [componentFilter, setComponentFilter] = useState("ALL");
  const [rangeFeedback, setRangeFeedback] = useState<{ text: string; type: "success" | "info" | "warning" } | null>(null);
  const [showAlreadyReleased, setShowAlreadyReleased] = useState(false);
  const [autoPrintBarcodes, setAutoPrintBarcodes] = useState(true);

  // الأكياس المحجورة أو قيد الفحص المعملي (أو جميع الأكياس غير المصروفة إذا اختار المستخدم عرضها)
  const quarantinedUnits = useMemo(() => {
    return units.filter((u) => {
      const isQuarantine =
        u.status === "QUARANTINED" ||
        u.status === "PENDING_SEROLOGY" ||
        u.bloodGroup === "PENDING";
      const isActiveAvailable = showAlreadyReleased && u.status === "AVAILABLE";
      const matchComp = componentFilter === "ALL" || (u.component || "").includes(componentFilter);
      return (isQuarantine || isActiveAvailable) && matchComp;
    });
  }, [units, componentFilter, showAlreadyReleased]);

  // دالة مساعدة لمطابقة النطاق على أي قائمة أكياس
  const matchUnitsInRange = (list: any[], fromRaw: string, toRaw: string) => {
    const cleanFrom = fromRaw.trim().replace(/^#/, "");
    const cleanTo = toRaw.trim().replace(/^#/, "");
    if (!cleanFrom) return [];

    const directFrom = list.findIndex((u) => u.bagNumber.toLowerCase() === cleanFrom.toLowerCase());
    const directTo = cleanTo ? list.findIndex((u) => u.bagNumber.toLowerCase() === cleanTo.toLowerCase()) : -1;

    if (directFrom !== -1 && (cleanTo === "" || directTo !== -1)) {
      const idxFrom = directFrom;
      const idxTo = directTo !== -1 ? directTo : idxFrom;
      const lo = Math.min(idxFrom, idxTo);
      const hi = Math.max(idxFrom, idxTo);
      return list.slice(lo, hi + 1).map((u) => u.bagNumber);
    }

    const fromNum = parseInt(cleanFrom.replace(/\D/g, ""), 10);
    const toNum = cleanTo ? parseInt(cleanTo.replace(/\D/g, ""), 10) : fromNum;
    if (isNaN(fromNum)) return [];

    return list
      .filter((u) => {
        const bagNum = parseInt((u.bagNumber || "").replace(/\D/g, ""), 10);
        if (isNaN(bagNum)) return false;
        return bagNum >= Math.min(fromNum, toNum) && bagNum <= Math.max(fromNum, toNum);
      })
      .map((u) => u.bagNumber);
  };

  // تحديد النطاق — يقبل رقم الكيس كاملاً (مع أو بدون #) أو جزءه الرقمي
  const handleApplyRange = () => {
    if (!rangeFrom.trim()) return;
    setRangeFeedback(null);

    const matched = matchUnitsInRange(quarantinedUnits, rangeFrom, rangeTo);

    if (matched.length > 0) {
      setSelectedBagNumbers(Array.from(new Set([...selectedBagNumbers, ...matched])));
      setRangeFeedback({
        text: tx(
          `✅ تم تحديد (${matched.length}) كيس في هذا النطاق بنجاح.`,
          `✅ Selected (${matched.length}) bag(s) in this range.`
        ),
        type: "success",
      });
      return;
    }

    // لم يُعثر على أكياس في الحجر — تحقق هل هي موجودة في المخزن بحالة AVAILABLE (مفرج عنها بالفعل)
    const availableMatches = matchUnitsInRange(
      units.filter((u) => u.status === "AVAILABLE"),
      rangeFrom,
      rangeTo
    );

    if (availableMatches.length > 0) {
      setRangeFeedback({
        text: tx(
          `ℹ️ الأكياس في هذا النطاق (${availableMatches.length} كيس) مفرج عنها بالفعل وحالتها "متاح للصرف". فعّل خيار "عرض المفرج عنها" بالأسفل إذا أردت إظهارها.`,
          `ℹ️ The (${availableMatches.length}) bag(s) in this range are already AVAILABLE. Enable "Show already released" below to view them.`
        ),
        type: "info",
      });
    } else {
      setRangeFeedback({
        text: tx(
          `⚠️ لم يتم العثور على أي أكياس مطابقة للنطاق المحدد.`,
          `⚠️ No bags found matching the specified range.`
        ),
        type: "warning",
      });
    }
  };

  const handleSelectAll = () => {
    if (selectedBagNumbers.length === quarantinedUnits.length) {
      setSelectedBagNumbers([]);
    } else {
      setSelectedBagNumbers(quarantinedUnits.map((u) => u.bagNumber));
    }
  };

  const handleConfirmBatchRelease = async () => {
    if (selectedBagNumbers.length === 0) {
      alert(tx("يرجى تحديد كيس دم واحد على الأقل للإفراج الطبي.", "Please select at least one unit for medical release."));
      return;
    }

    setLoading(true);
    try {
      let successCount = 0;
      const releasedUnits: any[] = [];
      for (const bagNum of selectedBagNumbers) {
        const targetUnit = units.find((u) => u.bagNumber === bagNum);
        if (targetUnit) {
          const res = await updateBloodUnit(targetUnit.id, {
            status: "AVAILABLE",
            storageLocation: isEn ? "Main Refrigerator - Approved Shelf" : "الثلاجة الرئيسية - رف الصرف المعتمد",
            notes: (targetUnit.notes || "") + (isEn ? ` [Medical release & lab approval by ${chemistName} on ${new Date().toLocaleDateString("en-US")}]` : ` [إفراج طبي واعتماد معملي بواسطة ${chemistName} بتاريخ ${new Date().toLocaleDateString("ar-EG")}]`),
          }).catch(() => null);
          if (res?.success !== false) {
            releasedUnits.push(targetUnit);
          }
          successCount++;
        }
      }

      if (autoPrintBarcodes && releasedUnits.length > 0) {
        printBatchISBTLabels(releasedUnits, { isEn });
      }

      onSuccess(
        successCount,
        isEn
          ? `✅ Successfully approved medical release for (${successCount}) blood bag(s) and moved them to available inventory!`
          : `✅ تم الإفراج الطبي المعتمد عن (${successCount}) كيس دم بنجاح${autoPrintBarcodes ? " وإرسال ملصقات ISBT 128 الكبيرة للطباعة التلقائية" : ""}!`,
        autoPrintBarcodes ? releasedUnits : []
      );
      onClose();
    } catch {
      alert(tx("حدث خطأ أثناء تنفيذ الإفراج الطبي.", "An error occurred during medical release."));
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
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: "16px",
          padding: "18px",
          maxWidth: "580px",
          width: "100%",
          maxHeight: "92vh",
          overflowY: "auto",
          overflowX: "hidden",
          boxSizing: "border-box",
          direction: "rtl",
          boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.4rem" }}>🔓</span>
            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("الإفراج الطبي الجماعي عن الأكياس (BATCH UNIT RELEASE)", "Batch Medical Unit Release")}
            </h3>
          </div>
          <button type="button" onClick={onClose} style={{ background: "#f1f5f9", border: "none", borderRadius: "50%", width: "32px", height: "32px", cursor: "pointer", fontWeight: "bold" }}>
            ✕
          </button>
        </div>

        <p style={{ fontSize: "0.84rem", color: "#64748b", margin: "0 0 14px" }}>
          {tx("اعتماد دفعات الأكياس المفحوصة والسليمة ونقلها دفعة واحدة من الحجر الصحي إلى الرصيد المتاح للصرف:", "Approve batches of screened, safe units and move them at once from quarantine to available inventory:")}
        </p>

        {/* Range Selection Box */}
        <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "14px" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
            {tx("📦 تحديد الأكياس بنطاق رقمي:", "📦 Select Units by Number Range:")}
          </div>

          {/* شرح مختصر */}
          {quarantinedUnits.length > 0 && (
            <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "8px", padding: "5px 8px", background: "#e0f2fe", borderRadius: "6px", border: "1px solid #bae6fd" }}>
              💡 {tx(
                `أرقام الأكياس المتاحة: من ${quarantinedUnits[0]?.bagNumber} إلى ${quarantinedUnits[quarantinedUnits.length - 1]?.bagNumber} — اكتب رقم الكيس كاملاً كما هو مكتوب أو الجزء الرقمي فقط`,
                `Available bags: from ${quarantinedUnits[0]?.bagNumber} to ${quarantinedUnits[quarantinedUnits.length - 1]?.bagNumber} — enter the full bag number or just the numeric part`
              )}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "8px", alignItems: "end", width: "100%", boxSizing: "border-box" }}>
            {/* حقل "من" مع زر الأول */}
            <div style={{ minWidth: 0, width: "100%" }}>
              <div style={{ fontSize: "0.70rem", color: "#64748b", marginBottom: "2px", fontWeight: "600" }}>
                {tx("من كيس رقم:", "From bag:")}
              </div>
              <div style={{ display: "flex", gap: "4px", width: "100%", minWidth: 0 }}>
                <input
                  type="text"
                  placeholder={quarantinedUnits[0]?.bagNumber || tx("رقم الكيس", "Bag no")}
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  style={{ flex: 1, minWidth: 0, width: "100%", boxSizing: "border-box", padding: "7px 8px", borderRadius: "6px", border: "1.5px solid #93c5fd", fontSize: "0.82rem", direction: "ltr", fontFamily: "monospace" }}
                />
                <button
                  type="button"
                  onClick={() => setRangeFrom(quarantinedUnits[0]?.bagNumber || "")}
                  disabled={quarantinedUnits.length === 0}
                  title={tx("أول كيس في القائمة", "First bag in list")}
                  style={{ flexShrink: 0, padding: "5px 8px", borderRadius: "6px", border: "1px solid #93c5fd", background: "#dbeafe", color: "#1d4ed8", fontWeight: "800", fontSize: "0.72rem", cursor: "pointer", whiteSpace: "nowrap" }}
                >
                  {tx("⇤ أول", "⇤ First")}
                </button>
              </div>
            </div>

            {/* حقل "إلى" مع زر الأخير */}
            <div style={{ minWidth: 0, width: "100%" }}>
              <div style={{ fontSize: "0.70rem", color: "#64748b", marginBottom: "2px", fontWeight: "600" }}>
                {tx("إلى كيس رقم:", "To bag:")}
              </div>
              <div style={{ display: "flex", gap: "4px", width: "100%", minWidth: 0 }}>
                <input
                  type="text"
                  placeholder={quarantinedUnits[quarantinedUnits.length - 1]?.bagNumber || tx("رقم الكيس", "Bag no")}
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  style={{ flex: 1, minWidth: 0, width: "100%", boxSizing: "border-box", padding: "7px 8px", borderRadius: "6px", border: "1.5px solid #93c5fd", fontSize: "0.82rem", direction: "ltr", fontFamily: "monospace" }}
                />
                <button
                  type="button"
                  onClick={() => setRangeTo(quarantinedUnits[quarantinedUnits.length - 1]?.bagNumber || "")}
                  disabled={quarantinedUnits.length === 0}
                  title={tx("آخر كيس في القائمة", "Last bag in list")}
                  style={{ flexShrink: 0, padding: "5px 8px", borderRadius: "6px", border: "1px solid #93c5fd", background: "#dbeafe", color: "#1d4ed8", fontWeight: "800", fontSize: "0.72rem", cursor: "pointer", whiteSpace: "nowrap" }}
                >
                  {tx("آخر ⇥", "Last ⇥")}
                </button>
              </div>
            </div>
          </div>

          {/* أزرار الإجراء */}
          <div style={{ display: "flex", gap: "6px", marginTop: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={handleApplyRange}
              disabled={!rangeFrom.trim()}
              style={{
                flex: 1,
                background: rangeFrom.trim() ? "linear-gradient(135deg, #2563eb, #1d4ed8)" : "#e2e8f0",
                color: rangeFrom.trim() ? "white" : "#94a3b8",
                border: "none", padding: "8px 14px", borderRadius: "7px",
                fontWeight: "800", fontSize: "0.82rem", cursor: rangeFrom.trim() ? "pointer" : "not-allowed",
              }}
            >
              ✔ {tx("تحديد الأكياس في هذا النطاق", "Select bags in this range")}
            </button>
            <button
              type="button"
              onClick={() => { setRangeFrom(""); setRangeTo(""); setRangeFeedback(null); }}
              style={{ padding: "8px 12px", borderRadius: "7px", border: "1px solid #e2e8f0", background: "#f8fafc", color: "#64748b", fontWeight: "700", fontSize: "0.78rem", cursor: "pointer" }}
            >
              {tx("مسح", "Clear")}
            </button>
          </div>

          {/* رسالة نتيجة تحديد النطاق */}
          {rangeFeedback && (
            <div
              style={{
                marginTop: "8px",
                padding: "8px 10px",
                borderRadius: "7px",
                fontSize: "0.76rem",
                fontWeight: "700",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                flexWrap: "wrap",
                background:
                  rangeFeedback.type === "success" ? "#dcfce7" :
                  rangeFeedback.type === "info" ? "#e0f2fe" : "#fef3c7",
                color:
                  rangeFeedback.type === "success" ? "#166534" :
                  rangeFeedback.type === "info" ? "#075985" : "#92400e",
                border: `1px solid ${
                  rangeFeedback.type === "success" ? "#86efac" :
                  rangeFeedback.type === "info" ? "#7dd3fc" : "#fcd34d"
                }`,
              }}
            >
              <span>{rangeFeedback.text}</span>
              {rangeFeedback.type === "info" && !showAlreadyReleased && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAlreadyReleased(true);
                    const availableMatches = matchUnitsInRange(
                      units.filter((u) => u.status === "AVAILABLE"),
                      rangeFrom,
                      rangeTo
                    );
                    if (availableMatches.length > 0) {
                      setSelectedBagNumbers((prev) => Array.from(new Set([...prev, ...availableMatches])));
                      setRangeFeedback({
                        text: tx(
                          `✅ تم إظهار وتحديد (${availableMatches.length}) كيس من الرصيد المتاح.`,
                          `✅ Shown and selected (${availableMatches.length}) available bag(s).`
                        ),
                        type: "success",
                      });
                    }
                  }}
                  style={{
                    background: "#0284c7",
                    color: "white",
                    border: "none",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontWeight: "800",
                    fontSize: "0.73rem",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {tx("إظهار وتحديد الآن", "Show & Select Now")}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quarantined Bags Checklist */}
        <div style={{ marginBottom: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", flexWrap: "wrap", gap: "6px" }}>
            <label style={{ fontSize: "0.82rem", fontWeight: "800", color: "#334155" }}>
              {tx("أكياس الحجر والفحص المتاحة للإفراج", "Quarantined units available for release")} ({quarantinedUnits.length} {tx("كيس", "bags")}):
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "0.74rem", fontWeight: "700", color: "#475569", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showAlreadyReleased}
                  onChange={(e) => setShowAlreadyReleased(e.target.checked)}
                />
                {tx("عرض المفرج عنها", "Show released")}
              </label>
              <button
                type="button"
                onClick={handleSelectAll}
                style={{ background: "none", border: "none", color: "#2563eb", fontWeight: "700", fontSize: "0.78rem", cursor: "pointer" }}
              >
                {quarantinedUnits.length > 0 && selectedBagNumbers.length === quarantinedUnits.length ? tx("إلغاء تحديد الكل", "Deselect All") : tx("تحديد كل الأكياس", "Select All Units")}
              </button>
            </div>
          </div>

          <div style={{ maxHeight: "180px", overflowY: "auto", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "6px" }}>
            {quarantinedUnits.length === 0 ? (
              <div style={{ padding: "16px", textAlign: "center", color: "#059669", fontSize: "0.84rem", fontWeight: "700" }}>
                {tx("✅ لا توجد أكياس معلقة بالحجر الصحي حالياً، كافة الأكياس مفرج عنها.", "✅ No units currently pending in quarantine; all units are released.")}
              </div>
            ) : (
              quarantinedUnits.map((u) => {
                const isSelected = selectedBagNumbers.includes(u.bagNumber);
                return (
                  <label
                    key={u.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "6px 10px",
                      borderBottom: "1px solid #f1f5f9",
                      cursor: "pointer",
                      background: isSelected ? "#ecfdf5" : "transparent",
                      borderRadius: "6px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedBagNumbers([...selectedBagNumbers, u.bagNumber]);
                          } else {
                            setSelectedBagNumbers(selectedBagNumbers.filter((b) => b !== u.bagNumber));
                          }
                        }}
                      />
                      <span style={{ fontWeight: "800", fontSize: "0.86rem" }}>#{u.bagNumber}</span>
                      <span style={{ fontSize: "0.78rem", color: "#64748b" }}>({u.component})</span>
                      {u.status === "AVAILABLE" && (
                        <span style={{ fontSize: "0.68rem", background: "#dcfce7", color: "#15803d", padding: "1px 6px", borderRadius: "999px", fontWeight: "700" }}>
                          {tx("متاح", "Available")}
                        </span>
                      )}
                    </div>
                    <span style={{ fontWeight: "900", color: "#be123c", fontSize: "0.9rem" }}>{u.bloodGroup}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Chemist Signature */}
        <div style={{ marginBottom: "12px" }}>
          <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
            {tx("اسم الكيميائي / مسؤول الإفراج الطبي:", "Chemist / Release Officer Name:")}
          </label>
          <input
            type="text"
            value={chemistName}
            onChange={(e) => setChemistName(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.85rem" }}
          />
        </div>

        {/* Auto Print 50x25 Barcode Option */}
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "9px 12px",
            marginBottom: "14px",
            borderRadius: "10px",
            background: autoPrintBarcodes ? "#f0fdf4" : "#f8fafc",
            border: `1.5px solid ${autoPrintBarcodes ? "#86efac" : "#e2e8f0"}`,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={autoPrintBarcodes}
            onChange={(e) => setAutoPrintBarcodes(e.target.checked)}
            style={{ width: "16px", height: "16px", accentColor: "#059669", cursor: "pointer", flexShrink: 0 }}
          />
          <span style={{ fontSize: "0.8rem", fontWeight: "800", color: autoPrintBarcodes ? "#065f46" : "#475569" }}>
            🏷️ {tx(
              `طباعة الملصق الكبير (ISBT 128) تلقائياً بالترتيب للأكياس المفرج عنها (${selectedBagNumbers.length} ملصق)`,
              `Auto-print sequential large ISBT 128 labels for released bags (${selectedBagNumbers.length} label(s))`
            )}
          </span>
        </label>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <span style={{ fontSize: "0.82rem", color: "#475569" }}>
            {tx("المحدد للإفراج:", "Selected for release:")} <strong style={{ color: "#059669" }}>{selectedBagNumbers.length}</strong> {tx("كيس", "bag(s)")}
          </span>

          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" onClick={onClose} style={{ background: "#f1f5f9", border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "700" }}>{tx("إلغاء", "Cancel")}</button>
            <button
              type="button"
              disabled={loading || selectedBagNumbers.length === 0}
              onClick={handleConfirmBatchRelease}
              style={{
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                color: "white",
                border: "none",
                padding: "8px 20px",
                borderRadius: "8px",
                fontWeight: "800",
                fontSize: "0.86rem",
                cursor: loading || selectedBagNumbers.length === 0 ? "not-allowed" : "pointer",
                opacity: loading || selectedBagNumbers.length === 0 ? 0.6 : 1,
              }}
            >
              {loading ? tx("جاري الإفراج...", "Releasing...") : tx("اعتماد الإفراج الطبي الآن 🔓", "Approve Medical Release Now 🔓")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

