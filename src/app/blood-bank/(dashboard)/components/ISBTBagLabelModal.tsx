"use client";

import { useEffect, useMemo, useState } from "react";
import { encodeCode128B } from "@/lib/barcodeUtils";
import { getSerologyTestsList } from "@/actions/bloodBankActions";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface ISBTBagLabelModalProps {
  unit: any;
  serology?: any | null;
  facilityName?: string;
  onClose: () => void;
  onOpenCompactModal?: (unit: any) => void;
}

const ISBT_BLOOD_GROUP_CODES: Record<string, { code: string; letter: string; rhText: string; isNeg: boolean }> = {
  "O+": { code: "5100", letter: "O", rhText: "Rh(D) POSITIVE", isNeg: false },
  "O-": { code: "9500", letter: "O", rhText: "Rh(D) NEGATIVE", isNeg: true },
  "A+": { code: "6200", letter: "A", rhText: "Rh(D) POSITIVE", isNeg: false },
  "A-": { code: "0600", letter: "A", rhText: "Rh(D) NEGATIVE", isNeg: true },
  "B+": { code: "7300", letter: "B", rhText: "Rh(D) POSITIVE", isNeg: false },
  "B-": { code: "1700", letter: "B", rhText: "Rh(D) NEGATIVE", isNeg: true },
  "AB+": { code: "8400", letter: "AB", rhText: "Rh(D) POSITIVE", isNeg: false },
  "AB-": { code: "2800", letter: "AB", rhText: "Rh(D) NEGATIVE", isNeg: true },
};

interface IsbtProductSpec {
  code: string;
  title: string;
  storage: string;
  warning: string;
  defaultVolume: number;
}

function getIsbtProductSpec(component: string): IsbtProductSpec {
  const c = (component || "").toLowerCase();
  if (c.includes("ffp") || c.includes("fresh frozen")) {
    return {
      code: "E8313V00",
      title: "FRESH FROZEN PLASMA /24H/-25C",
      storage: "Store at temperature under -25C",
      warning: "Do not transfuse if the bag is not clear",
      defaultVolume: 200,
    };
  }
  if (c === "fp" || c.includes("frozen plasma")) {
    return {
      code: "E8314V00",
      title: "FROZEN PLASMA (FP)",
      storage: "Store at temperature under -25C",
      warning: "Do not transfuse if the bag is not clear",
      defaultVolume: 200,
    };
  }
  if (c.includes("csp") || c.includes("cryo-poor")) {
    return {
      code: "E8320V00",
      title: "CRYO-POOR PLASMA (CSP)",
      storage: "Store at temperature under -25C",
      warning: "Do not transfuse if the bag is not clear",
      defaultVolume: 200,
    };
  }
  if (c.includes("cryo")) {
    return {
      code: "E8400V00",
      title: "CRYOPRECIPITATE (AHF)",
      storage: "Store at temperature under -25C",
      warning: "Do not transfuse if the bag is not clear",
      defaultVolume: 30,
    };
  }
  if (c.includes("plt") || c.includes("platelet")) {
    return {
      code: "E3010V00",
      title: "PLATELET CONCENTRATE",
      storage: "Store at 20-24C with continuous agitation",
      warning: "Do not refrigerate. Transfuse with filter.",
      defaultVolume: 60,
    };
  }
  if (c.includes("cpda")) {
    return {
      code: "E0240V00",
      title: "PACKED RED BLOOD CELLS CPDA-1",
      storage: "Store at temperature between 2-6 C",
      warning: "Do not pierce and do not inject medication",
      defaultVolume: 300,
    };
  }
  if (c.includes("filter")) {
    return {
      code: "E0427V00",
      title: "LEUKOREDUCED PACKED RBCs",
      storage: "Store at temperature between 2-6 C",
      warning: "Do not pierce and do not inject medication",
      defaultVolume: 280,
    };
  }
  if (c.includes("irradiat")) {
    return {
      code: "E0428V00",
      title: "IRRADIATED PACKED RBCs",
      storage: "Store at temperature between 2-6 C",
      warning: "Do not pierce and do not inject medication",
      defaultVolume: 280,
    };
  }
  if (c.includes("whole")) {
    return {
      code: "E0001V00",
      title: "WHOLE BLOOD CPDA-1",
      storage: "Store at temperature between 2-6 C",
      warning: "Do not pierce and do not inject medication",
      defaultVolume: 450,
    };
  }
  return {
    code: "E0426V00",
    title: "PACKED RED BLOOD CELLS SAGM",
    storage: "Store at temperature between 2-6 C",
    warning: "Do not pierce and do not inject medication",
    defaultVolume: 300,
  };
}

function formatIsbtDate(d: string | Date | null | undefined, withTime = false): string {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "—";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(dt.getDate()).padStart(2, "0");
  const mon = months[dt.getMonth()];
  const year = dt.getFullYear();
  return withTime ? `${day} ${mon} ${year} 23:59` : `${day} ${mon} ${year}`;
}

function toIsbtNumericDate(d: string | Date | null | undefined, isExpiry = false): string {
  const dt = d ? new Date(d) : new Date();
  const valid = isNaN(dt.getTime()) ? new Date() : dt;
  const yy = String(valid.getFullYear()).slice(-2);
  const startOfYear = new Date(valid.getFullYear(), 0, 0);
  const diff = valid.getTime() - startOfYear.getTime();
  const dayOfYear = String(Math.max(1, Math.floor(diff / (1000 * 60 * 60 * 24)))).padStart(3, "0");
  return isExpiry ? `0${yy}${dayOfYear}2359` : `0${yy}${dayOfYear}0900`;
}

export function getUnitIsbtReadiness(unit: any, serology: any) {
  if (!unit) {
    return {
      eligibleForFinal: false,
      serologyPassed: false,
      serologyPositive: false,
      isReleasedToDispensing: false,
      reasonAr: "لا توجد بيانات للوحدة",
      reasonEn: "Unit data missing",
    };
  }

  const isDiscardedOrExpired = unit.status === "DISCARDED" || unit.status === "EXPIRED";
  const serPositive = Boolean(
    serology &&
      (serology.resultStatus === "FAILED" ||
        serology.hiv === "POSITIVE" ||
        serology.hcv === "POSITIVE" ||
        serology.hbsAg === "POSITIVE" ||
        serology.syphilis === "POSITIVE")
  );
  const serPassed = Boolean(
    serology &&
      serology.sampleReceived !== false &&
      serology.resultStatus === "PASSED" &&
      !serPositive
  );
  const bgConfirmed =
    Boolean(unit.bloodGroup && unit.bloodGroup !== "PENDING") &&
    (!serology?.serologyBloodGroup ||
      serology.serologyBloodGroup === "PENDING" ||
      serology.serologyBloodGroup === unit.bloodGroup);

  const needsInHouseSerology =
    unit.sourceType === "DONOR" || Boolean(unit.notes && unit.notes.includes("[REQUIRES_SEROLOGY]"));

  const isReleasedToDispensing =
    unit.status === "READY_FOR_ISSUING" ||
    unit.status === "AVAILABLE" ||
    unit.status === "RESERVED" ||
    unit.status === "COMPATIBLE" ||
    unit.status === "ISSUED";

  if (isDiscardedOrExpired) {
    return {
      eligibleForFinal: false,
      serologyPassed: serPassed,
      serologyPositive: serPositive,
      isReleasedToDispensing,
      reasonAr: "⛔ الوحدة منتهية الصلاحية أو مُعدمة — غير مصرح بطباعة الملصق النهائي.",
      reasonEn: "⛔ Unit is discarded or expired — final label printing blocked.",
    };
  }

  if (serPositive) {
    return {
      eligibleForFinal: false,
      serologyPassed: false,
      serologyPositive: true,
      isReleasedToDispensing,
      reasonAr: "⛔ خطر فيروسي: نتيجة السيرولوجي موجبة — يُمنع تماماً طباعة ملصق الصرف النهائي!",
      reasonEn: "⛔ Viral Hazard: Serology result is POSITIVE — final label printing strictly blocked!",
    };
  }

  if (!bgConfirmed) {
    return {
      eligibleForFinal: false,
      serologyPassed: serPassed,
      serologyPositive: false,
      isReleasedToDispensing,
      reasonAr: "⏳ لم تُعتمد الفصيلة النهائية بعد — متاح طباعة استيكر رقم التبرع (DIN) المبدئي فقط.",
      reasonEn: "⏳ Blood group not finalized yet — only Stage 1 initial DIN sticker is permitted.",
    };
  }

  if (needsInHouseSerology && !serPassed) {
    return {
      eligibleForFinal: false,
      serologyPassed: false,
      serologyPositive: false,
      isReleasedToDispensing,
      reasonAr: "🧪 لم تكتمل نتائج السيرولوجي والفيروسات بعد — متاح طباعة استيكر رقم التبرع (DIN) المبدئي فقط.",
      reasonEn: "🧪 Serology viral screening not yet PASSED — only Stage 1 DIN sticker is permitted.",
    };
  }

  if (!isReleasedToDispensing) {
    return {
      eligibleForFinal: false,
      serologyPassed: serPassed,
      serologyPositive: false,
      isReleasedToDispensing: false,
      reasonAr: "🔒 الكيس لم يُعتمد تسليمه لقسم الصرف بعد — يجب اعتماده من قسم المشتقات أو الإفراج الطبي أولاً.",
      reasonEn: "🔒 Bag not yet released to Dispensing — approve component release / medical release first.",
    };
  }

  return {
    eligibleForFinal: true,
    serologyPassed: serPassed || !needsInHouseSerology,
    serologyPositive: false,
    isReleasedToDispensing: true,
    reasonAr: "✅ مكتمل السيرولوجي والمشتقات ومُعتمد للتسليم لقسم الصرف — الملصق النهائي (ISBT 128) جاهز للطباعة.",
    reasonEn: "✅ Serology, Components & Release verified — Final ISBT 128 bag label unlocked for Dispensing handover.",
  };
}

export default function ISBTBagLabelModal({
  unit,
  serology: initialSerology,
  facilityName = "Central Blood Bank",
  onClose,
  onOpenCompactModal,
}: ISBTBagLabelModalProps) {
  const { tx, isEn } = useBloodBankLanguage();
  const [loadedSerology, setLoadedSerology] = useState<any | null>(initialSerology ?? null);
  const [loadingSerology, setLoadingSerology] = useState<boolean>(!initialSerology);

  useEffect(() => {
    if (initialSerology !== undefined) {
      setLoadedSerology(initialSerology);
      setLoadingSerology(false);
      return;
    }
    let active = true;
    getSerologyTestsList()
      .then((res) => {
        if (!active) return;
        if (res.success && Array.isArray(res.data)) {
          const base = (unit?.bagNumber || "").replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();
          const match = res.data.find(
            (t: any) => t.bagNumber === unit?.bagNumber || t.bagNumber === base
          );
          setLoadedSerology(match || null);
        }
      })
      .finally(() => {
        if (active) setLoadingSerology(false);
      });
    return () => {
      active = false;
    };
  }, [unit?.bagNumber, initialSerology]);

  const readiness = useMemo(() => getUnitIsbtReadiness(unit, loadedSerology), [unit, loadedSerology]);

  const [labelStageMode, setLabelStageMode] = useState<"DIN_STICKER" | "ISBT_FINAL">(
    readiness.eligibleForFinal ? "ISBT_FINAL" : "DIN_STICKER"
  );

  useEffect(() => {
    setLabelStageMode(readiness.eligibleForFinal ? "ISBT_FINAL" : "DIN_STICKER");
  }, [readiness.eligibleForFinal]);

  const [facilityTitle, setFacilityTitle] = useState(
    unit?.sourceType === "OUTSOURCE" && unit?.supplierName ? unit.supplierName : facilityName
  );
  const [dinCopies, setDinCopies] = useState<number>(1);
  const [includeBottomDin, setIncludeBottomDin] = useState<boolean>(false);
  const [isbtSize, setIsbtSize] = useState<"100x100" | "90x90">("100x100");
  const [dinSize, setDinSize] = useState<"50x25" | "45x20">("50x25");

  const dinValue = (unit?.bagNumber || unit?.barcode || "DN-0000").replace(/\*/g, "").trim();
  const rawBarcode = (unit?.barcode || unit?.bagNumber || "DN-0000").replace(/\*/g, "").trim();
  const productSpec = getIsbtProductSpec(unit?.component || "");
  const bgInfo = ISBT_BLOOD_GROUP_CODES[(unit?.bloodGroup || "").toUpperCase()] || {
    code: "0000",
    letter: unit?.bloodGroup || "?",
    rhText: "",
    isNeg: false,
  };

  const donationDateRaw = unit?.donationDate || unit?.receivedDate || unit?.createdAt;
  const processedDateRaw = unit?.donationDate || unit?.receivedDate || unit?.createdAt;
  const expiryDateRaw = unit?.expiryDate;
  const volume = unit?.volumeMl || productSpec.defaultVolume;

  const dinBarcode = encodeCode128B(dinValue);
  const donDateBarcode = encodeCode128B(toIsbtNumericDate(donationDateRaw, false));
  const bgBarcode = encodeCode128B(bgInfo.code);
  const prodBarcode = encodeCode128B(productSpec.code);
  const expBarcode = encodeCode128B(toIsbtNumericDate(expiryDateRaw, true));

  const serologyRows = [
    { label: "HBsAg", val: loadedSerology?.hbsAg === "POSITIVE" ? "Positive" : "Negative" },
    { label: "HCV Ab", val: loadedSerology?.hcv === "POSITIVE" ? "Positive" : "Negative" },
    { label: "HIV 1/2 Ag&Ab", val: loadedSerology?.hiv === "POSITIVE" ? "Positive" : "Negative" },
    { label: "Syphilis Ab", val: loadedSerology?.syphilis === "POSITIVE" ? "Positive" : "Negative" },
    {
      label: "HBV, HCV & HIV NAT",
      val: readiness.serologyPositive ? "Reactive" : "Negative",
    },
  ];

  const renderSvgBars = (enc: { bars: { x: number; w: number }[]; totalWidth: number }, cls: string) => `
    <svg viewBox="0 0 ${enc.totalWidth} 36" class="${cls}" preserveAspectRatio="none">
      ${enc.bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="36" fill="#000000" />`).join("")}
    </svg>
  `;

  const handlePrintDinOnly = () => {
    const win = window.open("", "_blank", "width=750,height=600");
    if (!win) {
      alert(tx("يرجى السماح بالنوافذ المنبثقة للطباعة", "Please allow pop-ups for printing"));
      return;
    }
    const w = dinSize === "50x25" ? "50mm" : "45mm";
    const h = dinSize === "50x25" ? "25mm" : "20mm";
    let stickers = "";
    for (let i = 0; i < dinCopies; i++) {
      stickers += `
        <div class="din-sticker">
          <div class="din-tag">${isEn ? "INITIAL DIN LABEL (PRE-RELEASE)" : "كود تعريف الكيس المبدئي (قبل الإفراج)"}</div>
          ${renderSvgBars(dinBarcode, "din-svg")}
          <div class="din-code">${dinValue}</div>
          <div class="din-sub">${unit?.lineNo ? `Tube: ${unit.lineNo} • ` : ""}${formatIsbtDate(donationDateRaw)}</div>
        </div>
      `;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html dir="ltr" lang="en">
        <head>
          <meta charset="utf-8" />
          <title>DIN Sticker - ${dinValue}</title>
          <style>
            @page { size: ${w} ${h}; margin: 0; }
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
            body { width: ${w}; background: #fff; color: #000; }
            .din-sticker {
              width: ${w};
              height: ${h};
              padding: 1.5mm 2.2mm;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              align-items: center;
              page-break-after: always;
              break-after: page;
              overflow: hidden;
            }
            .din-sticker:last-child { page-break-after: auto; break-after: auto; }
            .din-tag { font-size: 5.5pt; font-weight: 800; color: #333; letter-spacing: 0.2px; white-space: nowrap; }
            .din-svg { width: 92%; height: ${dinSize === "50x25" ? "9.5mm" : "7.5mm"}; display: block; }
            .din-code { font-family: monospace; font-size: 9pt; font-weight: 900; letter-spacing: 0.6px; }
            .din-sub { font-size: 5.8pt; font-weight: 700; color: #444; }
          </style>
        </head>
        <body>
          ${stickers}
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handlePrintFinalISBT = () => {
    if (!readiness.eligibleForFinal) {
      alert(isEn ? readiness.reasonEn : readiness.reasonAr);
      return;
    }
    const win = window.open("", "_blank", "width=850,height=900");
    if (!win) {
      alert(tx("يرجى السماح بالنوافذ المنبثقة للطباعة", "Please allow pop-ups for printing"));
      return;
    }

    const dim = isbtSize === "100x100" ? "100mm" : "90mm";
    const donDateNumeric = toIsbtNumericDate(donationDateRaw, false);
    const expDateNumeric = toIsbtNumericDate(expiryDateRaw, true);

    const dinBottomHtml = includeBottomDin
      ? `
        <div class="din-bottom-sticker">
          ${renderSvgBars(dinBarcode, "din-bot-svg")}
          <div class="din-bot-text">${dinValue}</div>
        </div>
      `
      : "";

    win.document.write(`
      <!DOCTYPE html>
      <html dir="ltr" lang="en">
        <head>
          <meta charset="utf-8" />
          <title>ISBT 128 Label - ${dinValue}</title>
          <style>
            @page { size: ${dim} ${includeBottomDin ? (isbtSize === "100x100" ? "122mm" : "112mm") : dim}; margin: 0; }
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
            body {
              background: #fff;
              color: #000;
              width: ${dim};
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .isbt-sheet {
              width: ${dim};
              height: ${dim};
              padding: 3mm;
              border: 0.4pt solid #000;
              display: grid;
              grid-template-columns: 52% 48%;
              grid-template-rows: 42% 58%;
              background: #fff;
            }
            @media print {
              .isbt-sheet { border: 0.4pt solid #000; }
            }
            .quad { padding: 1.5mm 2mm; display: flex; flex-direction: column; overflow: hidden; }
            .q-tl { border-right: 0.6pt solid #000; border-bottom: 0.6pt solid #000; justify-content: space-between; }
            .q-tr { border-bottom: 0.6pt solid #000; align-items: center; justify-content: space-between; }
            .q-bl { border-right: 0.6pt solid #000; justify-content: space-between; }
            .q-br { justify-content: space-between; }

            .bar-svg-sm { width: 92%; height: 6.5mm; display: block; }
            .bar-svg-md { width: 95%; height: 7.5mm; display: block; }
            .din-txt { font-size: 8.5pt; font-weight: 900; letter-spacing: 0.4px; margin-top: 1px; }
            .facility-txt { font-size: 7pt; font-weight: 800; line-height: 1.15; }
            .don-date-lbl { font-size: 6.2pt; font-weight: 700; margin-top: 1px; }
            .num-small { font-family: monospace; font-size: 6pt; font-weight: 700; }

            .bg-top-row { width: 100%; display: flex; flex-direction: column; align-items: center; }
            .bg-code-num { font-size: 7pt; font-weight: 800; align-self: flex-start; margin-left: 2mm; }
            .abo-box {
              font-size: 28pt;
              font-weight: 900;
              line-height: 0.95;
              letter-spacing: -1px;
              margin: 1mm 0;
              text-align: center;
            }
            .rh-bar {
              width: 100%;
              text-align: center;
              font-size: 8.5pt;
              font-weight: 900;
              padding: 1.2mm 1mm;
              border: 1pt solid #000;
              background: ${bgInfo.isNeg ? "#000000" : "#ffffff"};
              color: ${bgInfo.isNeg ? "#ffffff" : "#000000"};
              letter-spacing: 0.3px;
            }

            .prod-code-txt { font-size: 7.2pt; font-weight: 800; margin-top: 1px; }
            .comp-title { font-size: 7.4pt; font-weight: 900; line-height: 1.15; margin: 1mm 0; text-transform: uppercase; }
            .proc-txt { font-size: 6.5pt; font-weight: 700; margin-bottom: 1mm; }
            .meta-list { font-size: 6pt; line-height: 1.3; font-weight: 600; }

            .exp-hdr { display: flex; justify-content: space-between; font-size: 6pt; font-weight: 800; margin-top: 1px; }
            .exp-date-val { font-size: 8pt; font-weight: 900; margin: 1mm 0 2mm; }
            .serology-tbl { width: 100%; border-collapse: collapse; font-size: 5.8pt; }
            .serology-tbl td { padding: 0.5mm 0; font-weight: 700; }
            .serology-tbl td:last-child { text-align: right; font-weight: 800; }
            .nat-row td { padding-top: 1mm; font-size: 5.5pt; border-top: 0.4pt dashed #888; }

            .din-bottom-sticker {
              margin-top: 3mm;
              width: 52mm;
              padding: 1.5mm 2mm;
              border: 0.5pt dashed #666;
              text-align: center;
              page-break-inside: avoid;
            }
            .din-bot-svg { width: 100%; height: 7.5mm; display: block; }
            .din-bot-text { font-family: monospace; font-size: 8pt; font-weight: 900; margin-top: 1px; }
          </style>
        </head>
        <body>
          <div class="isbt-sheet">
            <div class="quad q-tl">
              <div>
                ${renderSvgBars(dinBarcode, "bar-svg-md")}
                <div class="din-txt">${dinValue}</div>
                <div class="facility-txt">${facilityTitle}</div>
              </div>
              <div>
                <div class="don-date-lbl">Donation Date: ${formatIsbtDate(donationDateRaw)}</div>
                ${renderSvgBars(donDateBarcode, "bar-svg-sm")}
                <div class="num-small">${donDateNumeric}</div>
              </div>
            </div>

            <div class="quad q-tr">
              <div class="bg-top-row">
                ${renderSvgBars(bgBarcode, "bar-svg-sm")}
                <div class="bg-code-num">${bgInfo.code}</div>
              </div>
              <div class="abo-box">${bgInfo.letter}</div>
              <div class="rh-bar">${bgInfo.rhText || unit?.bloodGroup || "ABO/Rh"}</div>
            </div>

            <div class="quad q-bl">
              <div>
                ${renderSvgBars(prodBarcode, "bar-svg-sm")}
                <div class="prod-code-txt">${productSpec.code}</div>
                <div class="comp-title">${productSpec.title}</div>
                <div class="proc-txt">Processed ${formatIsbtDate(processedDateRaw)}</div>
              </div>
              <div class="meta-list">
                <div>Volume: <strong>${volume} ml</strong></div>
                <div>${productSpec.storage}</div>
                <div>Transfuse with filter.</div>
                <div>${productSpec.warning}</div>
              </div>
            </div>

            <div class="quad q-br">
              <div>
                ${renderSvgBars(expBarcode, "bar-svg-md")}
                <div class="exp-hdr">
                  <span>${expDateNumeric}</span>
                  <span>EXPIRY DATE</span>
                </div>
                <div class="exp-date-val">${formatIsbtDate(expiryDateRaw, true)}</div>
              </div>
              <table class="serology-tbl">
                ${serologyRows
                  .map(
                    (r, i) => `
                  <tr class="${i === serologyRows.length - 1 ? "nat-row" : ""}">
                    <td>${r.label}</td>
                    <td>${r.val}</td>
                  </tr>`
                  )
                  .join("")}
              </table>
            </div>
          </div>
          ${dinBottomHtml}
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.78)",
        backdropFilter: "blur(4px)",
        zIndex: 1350,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "940px",
          maxHeight: "94vh",
          overflowY: "auto",
          boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.35)",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 24px",
            background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "12px",
                background: readiness.eligibleForFinal
                  ? "linear-gradient(135deg, #059669, #047857)"
                  : "linear-gradient(135deg, #d97706, #b45309)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.3rem",
              }}
            >
              {readiness.eligibleForFinal ? "🏷️" : "🔒"}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.12rem", fontWeight: "800" }}>
                {tx("نظام ملصقات أكياس الدم القياسي (ISBT 128 Two-Stage Labeling)", "ISBT 128 Two-Stage Blood Bag Labeling")}
              </h3>
              <p style={{ margin: "2px 0 0", color: "#94a3b8", fontSize: "0.78rem" }}>
                {tx(
                  "المرحلة 1: استيكر رقم التبرع (DIN) للسحب والفحص • المرحلة 2: الملصق النهائي الكامل عند التسليم لقسم الصرف بعد السيرولوجي والمشتقات",
                  "Stage 1: Initial DIN sticker for phlebotomy/lab • Stage 2: Final ISBT 128 bag label upon Dispensing handover after Serology & Components"
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.12)",
              border: "none",
              color: "#ffffff",
              width: "34px",
              height: "34px",
              borderRadius: "50%",
              cursor: "pointer",
              fontWeight: "bold",
            }}
          >
            ✕
          </button>
        </div>

        {/* Safety Gate Status Banner */}
        <div
          style={{
            margin: "16px 24px 0",
            padding: "11px 16px",
            borderRadius: "12px",
            fontSize: "0.84rem",
            fontWeight: "800",
            background: readiness.eligibleForFinal
              ? "#ecfdf5"
              : readiness.serologyPositive
              ? "#fef2f2"
              : "#fffbeb",
            color: readiness.eligibleForFinal
              ? "#065f46"
              : readiness.serologyPositive
              ? "#991b1b"
              : "#92400e",
            border: `1.5px solid ${
              readiness.eligibleForFinal
                ? "#34d399"
                : readiness.serologyPositive
                ? "#f87171"
                : "#fcd34d"
            }`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <span>
            {loadingSerology
              ? tx("⏳ جاري التحقق من نتائج السيرولوجي...", "⏳ Verifying serology clearance...")
              : isEn
              ? readiness.reasonEn
              : readiness.reasonAr}
          </span>
          {onOpenCompactModal && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCompactModal(unit);
              }}
              style={{
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                color: "#334155",
                padding: "4px 10px",
                borderRadius: "7px",
                fontSize: "0.75rem",
                fontWeight: "800",
                cursor: "pointer",
              }}
            >
              🧾 {tx("ملصق الصرف للمريض (50×25)", "Patient Issue Sticker (50×25)")}
            </button>
          )}
        </div>

        {/* Stage Switcher */}
        <div style={{ padding: "14px 24px 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <button
            type="button"
            onClick={() => setLabelStageMode("DIN_STICKER")}
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              border: labelStageMode === "DIN_STICKER" ? "2px solid #d97706" : "1px solid #cbd5e1",
              background: labelStageMode === "DIN_STICKER" ? "#fffbeb" : "#f8fafc",
              color: labelStageMode === "DIN_STICKER" ? "#92400e" : "#475569",
              fontWeight: "800",
              fontSize: "0.85rem",
              cursor: "pointer",
              textAlign: "center",
            }}
          >
            <div>🏷️ {tx("المرحلة 1: استيكر رقم الكيس المبدئي (DIN)", "Stage 1: Initial Bag DIN Sticker")}</div>
            <div style={{ fontSize: "0.72rem", fontWeight: "600", marginTop: "2px", opacity: 0.85 }}>
              {tx("يُطبع أثناء السحب والفصل والفحص المعملي", "Printed during collection, processing & testing")}
            </div>
          </button>

          <button
            type="button"
            disabled={!readiness.eligibleForFinal}
            onClick={() => readiness.eligibleForFinal && setLabelStageMode("ISBT_FINAL")}
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              border:
                labelStageMode === "ISBT_FINAL"
                  ? "2px solid #059669"
                  : "1px solid #cbd5e1",
              background: !readiness.eligibleForFinal
                ? "#f1f5f9"
                : labelStageMode === "ISBT_FINAL"
                ? "#ecfdf5"
                : "#f8fafc",
              color: !readiness.eligibleForFinal
                ? "#94a3b8"
                : labelStageMode === "ISBT_FINAL"
                ? "#065f46"
                : "#475569",
              fontWeight: "800",
              fontSize: "0.85rem",
              cursor: readiness.eligibleForFinal ? "pointer" : "not-allowed",
              textAlign: "center",
            }}
          >
            <div>
              {readiness.eligibleForFinal ? "🩸" : "🔒"}{" "}
              {tx("المرحلة 2: الملصق النهائي الكامل (ISBT 128)", "Stage 2: Final ISBT 128 Full Bag Label")}
            </div>
            <div style={{ fontSize: "0.72rem", fontWeight: "600", marginTop: "2px", opacity: 0.85 }}>
              {readiness.eligibleForFinal
                ? tx("يُطبع عند التسليم لقسم الصرف بعد السيرولوجي والمشتقات", "Printed at Dispensing handover after Serology & Components")
                : tx("مقفول لحين إتمام السيرولوجي والاعتماد", "Locked until Serology & Release completion")}
            </div>
          </button>
        </div>

        {/* Main Body: Preview + Controls */}
        <div
          style={{
            padding: "20px 24px 24px",
            display: "grid",
            gridTemplateColumns: "1.15fr 0.85fr",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* Left: Live Visual Preview */}
          <div
            style={{
              background: "#f1f5f9",
              border: "2px dashed #cbd5e1",
              borderRadius: "16px",
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minHeight: "340px",
            }}
          >
            {labelStageMode === "DIN_STICKER" ? (
              <div
                dir="ltr"
                style={{
                  width: "240px",
                  background: "#ffffff",
                  border: "1px solid #94a3b8",
                  borderRadius: "8px",
                  padding: "12px 14px",
                  boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
                  textAlign: "center",
                  color: "#000000",
                }}
              >
                <div style={{ fontSize: "0.66rem", fontWeight: "800", color: "#475569", marginBottom: "6px" }}>
                  INITIAL DIN LABEL (PRE-RELEASE)
                </div>
                <svg viewBox={`0 0 ${dinBarcode.totalWidth} 36`} style={{ width: "92%", height: "42px", display: "block", margin: "0 auto" }} preserveAspectRatio="none">
                  {dinBarcode.bars.map((b, i) => (
                    <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000000" />
                  ))}
                </svg>
                <div style={{ fontFamily: "monospace", fontWeight: "900", fontSize: "1rem", marginTop: "4px", letterSpacing: "0.5px" }}>
                  {dinValue}
                </div>
                <div style={{ fontSize: "0.68rem", color: "#475569", marginTop: "3px", fontWeight: "700" }}>
                  {unit?.lineNo ? `Tube: ${unit.lineNo} • ` : ""}
                  {formatIsbtDate(donationDateRaw)}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                {/* 4-Quadrant ISBT 128 Preview */}
                <div
                  dir="ltr"
                  style={{
                    width: "350px",
                    height: "350px",
                    background: "#ffffff",
                    border: "1.5px solid #0f172a",
                    padding: "10px",
                    boxShadow: "0 14px 32px rgba(0,0,0,0.12)",
                    display: "grid",
                    gridTemplateColumns: "52% 48%",
                    gridTemplateRows: "42% 58%",
                    color: "#000000",
                    fontFamily: "Arial, Helvetica, sans-serif",
                  }}
                >
                  {/* Top Left */}
                  <div style={{ borderRight: "1px solid #000", borderBottom: "1px solid #000", padding: "4px 6px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <svg viewBox={`0 0 ${dinBarcode.totalWidth} 36`} style={{ width: "95%", height: "26px", display: "block" }} preserveAspectRatio="none">
                        {dinBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                      </svg>
                      <div style={{ fontSize: "0.78rem", fontWeight: "900", marginTop: "2px" }}>{dinValue}</div>
                      <div style={{ fontSize: "0.66rem", fontWeight: "800", lineHeight: 1.15 }}>{facilityTitle}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.58rem", fontWeight: "700" }}>Donation Date: {formatIsbtDate(donationDateRaw)}</div>
                      <svg viewBox={`0 0 ${donDateBarcode.totalWidth} 36`} style={{ width: "90%", height: "20px", display: "block", marginTop: "2px" }} preserveAspectRatio="none">
                        {donDateBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                      </svg>
                      <div style={{ fontSize: "0.55rem", fontFamily: "monospace", fontWeight: "700" }}>{toIsbtNumericDate(donationDateRaw, false)}</div>
                    </div>
                  </div>

                  {/* Top Right */}
                  <div style={{ borderBottom: "1px solid #000", padding: "4px 6px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ width: "100%" }}>
                      <svg viewBox={`0 0 ${bgBarcode.totalWidth} 36`} style={{ width: "86%", height: "22px", display: "block", margin: "0 auto" }} preserveAspectRatio="none">
                        {bgBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                      </svg>
                      <div style={{ fontSize: "0.66rem", fontWeight: "800", paddingLeft: "8px" }}>{bgInfo.code}</div>
                    </div>
                    <div style={{ fontSize: "2.35rem", fontWeight: "900", lineHeight: 0.9 }}>{bgInfo.letter}</div>
                    <div
                      style={{
                        width: "100%",
                        textAlign: "center",
                        fontSize: "0.72rem",
                        fontWeight: "900",
                        padding: "3px 4px",
                        border: "1.5px solid #000",
                        background: bgInfo.isNeg ? "#000000" : "#ffffff",
                        color: bgInfo.isNeg ? "#ffffff" : "#000000",
                      }}
                    >
                      {bgInfo.rhText || unit?.bloodGroup}
                    </div>
                  </div>

                  {/* Bottom Left */}
                  <div style={{ borderRight: "1px solid #000", padding: "6px 6px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <svg viewBox={`0 0 ${prodBarcode.totalWidth} 36`} style={{ width: "88%", height: "22px", display: "block" }} preserveAspectRatio="none">
                        {prodBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                      </svg>
                      <div style={{ fontSize: "0.66rem", fontWeight: "800", marginTop: "2px" }}>{productSpec.code}</div>
                      <div style={{ fontSize: "0.68rem", fontWeight: "900", lineHeight: 1.15, marginTop: "2px" }}>{productSpec.title}</div>
                      <div style={{ fontSize: "0.60rem", fontWeight: "700", marginTop: "3px" }}>Processed {formatIsbtDate(processedDateRaw)}</div>
                    </div>
                    <div style={{ fontSize: "0.56rem", lineHeight: 1.35, fontWeight: "600" }}>
                      <div>Volume: <strong>{volume} ml</strong></div>
                      <div>{productSpec.storage}</div>
                      <div>Transfuse with filter.</div>
                      <div>{productSpec.warning}</div>
                    </div>
                  </div>

                  {/* Bottom Right */}
                  <div style={{ padding: "6px 6px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <svg viewBox={`0 0 ${expBarcode.totalWidth} 36`} style={{ width: "95%", height: "24px", display: "block" }} preserveAspectRatio="none">
                        {expBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                      </svg>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.55rem", fontWeight: "800", marginTop: "2px" }}>
                        <span>{toIsbtNumericDate(expiryDateRaw, true)}</span>
                        <span>EXPIRY DATE</span>
                      </div>
                      <div style={{ fontSize: "0.72rem", fontWeight: "900", marginTop: "2px" }}>
                        {formatIsbtDate(expiryDateRaw, true)}
                      </div>
                    </div>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.54rem", fontWeight: "700" }}>
                      <tbody>
                        {serologyRows.map((r, i) => (
                          <tr key={r.label} style={{ borderTop: i === serologyRows.length - 1 ? "1px dashed #94a3b8" : "none" }}>
                            <td style={{ padding: "1.5px 0" }}>{r.label}</td>
                            <td style={{ textAlign: "right", fontWeight: "800", color: r.val === "Negative" ? "#065f46" : "#b91c1c" }}>{r.val}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bottom DIN repeat sticker preview */}
                {includeBottomDin && (
                  <div
                    dir="ltr"
                    style={{
                      width: "190px",
                      background: "#ffffff",
                      border: "1px dashed #64748b",
                      padding: "6px 10px",
                      textAlign: "center",
                      color: "#000",
                    }}
                  >
                    <svg viewBox={`0 0 ${dinBarcode.totalWidth} 36`} style={{ width: "100%", height: "24px", display: "block" }} preserveAspectRatio="none">
                      {dinBarcode.bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={36} fill="#000" />)}
                    </svg>
                    <div style={{ fontFamily: "monospace", fontSize: "0.72rem", fontWeight: "900", marginTop: "2px" }}>
                      {dinValue}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Settings & Actions */}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px", fontSize: "0.82rem" }}>
              <div style={{ fontWeight: "900", color: "#0f172a", marginBottom: "8px" }}>
                📦 {tx("ملخص بيانات الوحدة:", "Unit Summary:")}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", color: "#475569" }}>
                <div>{tx("رقم الكيس:", "Bag #:")} <strong style={{ color: "#0f172a" }}>{dinValue}</strong></div>
                <div>{tx("الفصيلة:", "Group:")} <strong style={{ color: "#be123c" }}>{unit?.bloodGroup || "—"}</strong></div>
                <div>{tx("المشتق:", "Component:")} <strong style={{ color: "#0f172a" }}>{unit?.component || "—"}</strong></div>
                <div>{tx("الحجم:", "Volume:")} <strong style={{ color: "#0f172a" }}>{volume} ml</strong></div>
                <div>{tx("كود المنتج:", "Product:")} <strong style={{ fontFamily: "monospace" }}>{productSpec.code}</strong></div>
                <div>{tx("الانتهاء:", "Expiry:")} <strong>{formatIsbtDate(expiryDateRaw)}</strong></div>
              </div>
            </div>

            {labelStageMode === "DIN_STICKER" ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontWeight: "700", fontSize: "0.8rem", marginBottom: "4px", color: "#334155" }}>
                      {tx("مقاس الاستيكر:", "Sticker Size:")}
                    </label>
                    <select
                      value={dinSize}
                      onChange={(e) => setDinSize(e.target.value as any)}
                      style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", fontWeight: "700", fontSize: "0.82rem" }}
                    >
                      <option value="50x25">50 × 25 mm</option>
                      <option value="45x20">45 × 20 mm</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: "700", fontSize: "0.8rem", marginBottom: "4px", color: "#334155" }}>
                      {tx("عدد النسخ (كيس + أنابيب):", "Copies (Bag + Tubes):")}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={dinCopies}
                      onChange={(e) => setDinCopies(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", textAlign: "center", fontWeight: "800" }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrintDinOnly}
                  style={{
                    marginTop: "6px",
                    padding: "12px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #d97706, #b45309)",
                    color: "#ffffff",
                    fontWeight: "800",
                    fontSize: "0.95rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    boxShadow: "0 6px 16px rgba(217,119,6,0.3)",
                  }}
                >
                  <span>🖨️</span>
                  <span>{tx("طباعة استيكر DIN المبدئي", "Print Initial DIN Sticker")} ({dinCopies})</span>
                </button>
              </>
            ) : (
              <>
                <div>
                  <label style={{ display: "block", fontWeight: "700", fontSize: "0.8rem", marginBottom: "4px", color: "#334155" }}>
                    {tx("اسم المركز / بنك الدم على الملصق:", "Center / Blood Bank Name on Label:")}
                  </label>
                  <input
                    type="text"
                    value={facilityTitle}
                    onChange={(e) => setFacilityTitle(e.target.value)}
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", fontSize: "0.85rem" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontWeight: "700", fontSize: "0.8rem", marginBottom: "4px", color: "#334155" }}>
                    {tx("مقاس الملصق الكامل (ISBT 128):", "ISBT 128 Label Size:")}
                  </label>
                  <select
                    value={isbtSize}
                    onChange={(e) => setIsbtSize(e.target.value as any)}
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", fontWeight: "700", fontSize: "0.85rem" }}
                  >
                    <option value="100x100">100 × 100 mm (4×4 in Standard)</option>
                    <option value="90x90">90 × 90 mm</option>
                  </select>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.82rem", fontWeight: "700", color: "#334155", cursor: "pointer", background: "#f8fafc", padding: "10px 12px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  <input
                    type="checkbox"
                    checked={includeBottomDin}
                    onChange={(e) => setIncludeBottomDin(e.target.checked)}
                  />
                  <span>{tx("تضمين استيكر رقم الكيس الصغير أسفل الملصق (DIN)", "Include bottom DIN barcode sticker")}</span>
                </label>

                <button
                  type="button"
                  onClick={handlePrintFinalISBT}
                  style={{
                    marginTop: "6px",
                    padding: "12px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #059669, #047857)",
                    color: "#ffffff",
                    fontWeight: "800",
                    fontSize: "0.95rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    boxShadow: "0 6px 16px rgba(5,150,105,0.3)",
                  }}
                >
                  <span>🖨️</span>
                  <span>{tx("طباعة ملصق ISBT 128 النهائي لقسم الصرف", "Print Final ISBT 128 Label for Dispensing")}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "10px",
                borderRadius: "10px",
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#475569",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              {tx("إغلاق", "Close")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
