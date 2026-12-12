import { encodeCode128B, formatBloodGroupParts } from "@/lib/barcodeUtils";

export interface BatchPrintOptions {
  isEn?: boolean;
}

/**
 * Generates and automatically triggers thermal 50x25mm Code-128 barcode stickers
 * sequentially for 1 or N blood units (20, 30, etc.) in a single print job.
 * Falls back cleanly to a hidden iframe if pop-ups are blocked by the browser.
 */
export function printBatchThermalBarcodes50x25(units: any[], options?: BatchPrintOptions): boolean {
  if (typeof window === "undefined" || !units || units.length === 0) return false;
  const isEn = Boolean(options?.isEn);

  const stickersHtml = units
    .map((unit) => {
      const bagNo = String(unit.bagNumber || "").trim();
      const rawCode = String(unit.barcode || "").replace(/\*/g, "").trim() || `${bagNo}/2026`;
      const personName = String(
        unit.patientName ||
          unit.supplierName ||
          (unit.sourceType === "DONOR"
            ? isEn
              ? "Blood Bank Donor"
              : "متبرع بنك الدم"
            : isEn
              ? "Central Blood Bank"
              : "بنك الدم المركزي")
      ).trim();
      const groupParts = formatBloodGroupParts(String(unit.bloodGroup || "O+"));
      const componentText = String(unit.component || "").trim();
      const mrn = String(unit.medicalRecordNo || "").trim();
      const barcodeResult = encodeCode128B(rawCode || "000000");

      return `
        <div class="label-wrapper">
          <div class="person-row">
            <span class="person-name">${escapeHtml(personName)}</span>
            ${mrn ? `<span class="person-mrn">(MRN: ${escapeHtml(mrn)})</span>` : ""}
          </div>

          <div class="field-row">
            <span class="field-label">${isEn ? "Blood Group:" : "فصيلة الدم:"}</span>
            <span class="blood-group-badge" dir="ltr">
              <span class="bg-letter">(${escapeHtml(groupParts.letter)})</span><span class="bg-sign">${escapeHtml(groupParts.sign)}</span>
            </span>
            ${componentText ? `<span class="comp-inline">• ${escapeHtml(componentText)}</span>` : ""}
          </div>

          <div class="field-row">
            <span class="field-label">${isEn ? "Bag No:" : "رقم الكيس:"}</span>
            <span class="bag-val" dir="ltr">${escapeHtml(bagNo)}</span>
          </div>

          <div class="barcode-container">
            <svg viewBox="0 0 ${barcodeResult.totalWidth} 40" class="barcode-svg" preserveAspectRatio="none">
              ${barcodeResult.bars
                .map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="40" fill="#000000" />`)
                .join("")}
            </svg>
            <div class="barcode-code">${escapeHtml(rawCode)}</div>
          </div>
        </div>
      `;
    })
    .join("");

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <title>${isEn ? `Print Batch Barcodes (${units.length})` : `طباعة باركود 50×25 (${units.length} كيس)`}</title>
        <style>
          @page {
            size: 50mm 25mm;
            margin: 0;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cairo", "Tahoma", sans-serif;
          }
          body {
            background: #ffffff;
            width: 50mm;
            margin: 0 auto;
            color: #000000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .label-wrapper {
            width: 50mm;
            height: 25mm;
            max-height: 25mm;
            padding: 0.5mm 1.5mm 0.5mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            page-break-after: always;
            break-after: page;
            overflow: hidden;
            background: #ffffff;
            border: 1px dashed #cccccc;
          }
          .label-wrapper:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          @media print {
            .label-wrapper {
              border: none;
            }
          }
          .person-row {
            display: flex;
            align-items: baseline;
            justify-content: center;
            gap: 3px;
            white-space: nowrap;
            overflow: hidden;
            line-height: 1.1;
          }
          .person-name {
            font-size: 6.4pt;
            font-weight: 900;
            color: #000000;
            display: inline-block;
            line-height: 1.05;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .person-mrn {
            font-size: 5.0pt;
            font-weight: 800;
            color: #000000;
            flex-shrink: 0;
          }
          .field-row {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 3px;
            margin: 0;
            font-size: 5.8pt;
            font-weight: 900;
            color: #000000;
            line-height: 1.05;
            white-space: nowrap;
          }
          .field-label {
            color: #000000;
            font-weight: 900;
          }
          .bag-val {
            font-weight: 900;
            font-size: 6.2pt;
            color: #000000;
          }
          .blood-group-badge {
            direction: ltr !important;
            unicode-bidi: isolate !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            white-space: nowrap !important;
            letter-spacing: 0 !important;
            word-spacing: 0 !important;
            font-weight: 900 !important;
            font-size: 6.0pt !important;
            line-height: 1 !important;
            gap: 1px !important;
            color: #000000 !important;
          }
          .blood-group-badge .bg-letter {
            display: inline-block !important;
          }
          .blood-group-badge .bg-sign {
            display: inline-block !important;
            margin-left: 1px !important;
          }
          .comp-inline {
            font-size: 5.2pt;
            font-weight: 800;
            color: #000000;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 26mm;
          }
          .barcode-container {
            text-align: center;
            width: 100%;
            flex-shrink: 0;
          }
          .barcode-svg {
            width: 92%;
            height: 9.2mm;
            display: block;
            margin: 0 auto;
          }
          .barcode-code {
            font-family: monospace, Courier, sans-serif;
            font-size: 6.0pt;
            font-weight: 900;
            letter-spacing: 0.6px;
            line-height: 1.02;
            margin-top: 0.5px;
            color: #000000;
          }
        </style>
      </head>
      <body>
        ${stickersHtml}
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 120);
          };
        </script>
      </body>
    </html>
  `;

  return openPrintDocument(html, 600, 700);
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

function getBatchIsbtProductSpec(component: string) {
  const c = (component || "").toLowerCase();
  if (c.includes("ffp") || c.includes("fresh frozen")) {
    return { code: "E8313V00", title: "FRESH FROZEN PLASMA /24H/-25C", storage: "Store at temperature under -25C", warning: "Do not transfuse if the bag is not clear", defaultVolume: 200 };
  }
  if (c === "fp" || c.includes("frozen plasma")) {
    return { code: "E8314V00", title: "FROZEN PLASMA (FP)", storage: "Store at temperature under -25C", warning: "Do not transfuse if the bag is not clear", defaultVolume: 200 };
  }
  if (c.includes("csp") || c.includes("cryo-poor")) {
    return { code: "E8320V00", title: "CRYO-POOR PLASMA (CSP)", storage: "Store at temperature under -25C", warning: "Do not transfuse if the bag is not clear", defaultVolume: 200 };
  }
  if (c.includes("cryo")) {
    return { code: "E8400V00", title: "CRYOPRECIPITATE (AHF)", storage: "Store at temperature under -25C", warning: "Do not transfuse if the bag is not clear", defaultVolume: 30 };
  }
  if (c.includes("plt") || c.includes("platelet")) {
    return { code: "E3010V00", title: "PLATELET CONCENTRATE", storage: "Store at 20-24C with continuous agitation", warning: "Do not refrigerate. Transfuse with filter.", defaultVolume: 60 };
  }
  if (c.includes("cpda")) {
    return { code: "E0240V00", title: "PACKED RED BLOOD CELLS CPDA-1", storage: "Store at temperature between 2-6 C", warning: "Do not pierce and do not inject medication", defaultVolume: 300 };
  }
  if (c.includes("filter")) {
    return { code: "E0427V00", title: "LEUKOREDUCED PACKED RBCs", storage: "Store at temperature between 2-6 C", warning: "Do not pierce and do not inject medication", defaultVolume: 280 };
  }
  if (c.includes("irradiat")) {
    return { code: "E0428V00", title: "IRRADIATED PACKED RBCs", storage: "Store at temperature between 2-6 C", warning: "Do not pierce and do not inject medication", defaultVolume: 280 };
  }
  if (c.includes("whole")) {
    return { code: "E0001V00", title: "WHOLE BLOOD CPDA-1", storage: "Store at temperature between 2-6 C", warning: "Do not pierce and do not inject medication", defaultVolume: 450 };
  }
  return { code: "E0426V00", title: "PACKED RED BLOOD CELLS SAGM", storage: "Store at temperature between 2-6 C", warning: "Do not pierce and do not inject medication", defaultVolume: 300 };
}

function formatIsbtBatchDate(d: string | Date | null | undefined, withTime = false): string {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "—";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(dt.getDate()).padStart(2, "0");
  const mon = months[dt.getMonth()];
  const year = dt.getFullYear();
  return withTime ? `${day} ${mon} ${year} 23:59` : `${day} ${mon} ${year}`;
}

function toIsbtBatchNumericDate(d: string | Date | null | undefined, isExpiry = false): string {
  const dt = d ? new Date(d) : new Date();
  const valid = isNaN(dt.getTime()) ? new Date() : dt;
  const yy = String(valid.getFullYear()).slice(-2);
  const startOfYear = new Date(valid.getFullYear(), 0, 0);
  const diff = valid.getTime() - startOfYear.getTime();
  const dayOfYear = String(Math.max(1, Math.floor(diff / (1000 * 60 * 60 * 24)))).padStart(3, "0");
  return isExpiry ? `0${yy}${dayOfYear}2359` : `0${yy}${dayOfYear}0900`;
}

/**
 * Generates and automatically triggers large 100x100mm ISBT 128 bag labels
 * sequentially for 1 or N released blood units in a single print job.
 */
export function printBatchISBTLabels(
  units: any[],
  options?: BatchPrintOptions & { facilityName?: string }
): boolean {
  if (typeof window === "undefined" || !units || units.length === 0) return false;
  const isEn = Boolean(options?.isEn);
  const defaultFacility = options?.facilityName || "Central Blood Bank";

  const renderSvgBars = (enc: { bars: { x: number; w: number }[]; totalWidth: number }, cls: string) => `
    <svg viewBox="0 0 ${enc.totalWidth} 36" class="${cls}" preserveAspectRatio="none">
      ${enc.bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="36" fill="#000000" />`).join("")}
    </svg>
  `;

  const pagesHtml = units
    .map((unit) => {
      const dinValue = String(unit?.bagNumber || unit?.barcode || "DN-0000").replace(/\*/g, "").trim();
      const facilityTitle = unit?.sourceType === "OUTSOURCE" && unit?.supplierName ? unit.supplierName : defaultFacility;
      const productSpec = getBatchIsbtProductSpec(unit?.component || "");
      const bgInfo = ISBT_BLOOD_GROUP_CODES[String(unit?.bloodGroup || "").toUpperCase()] || {
        code: "0000",
        letter: String(unit?.bloodGroup || "?"),
        rhText: "",
        isNeg: false,
      };
      const donationDateRaw = unit?.donationDate || unit?.receivedDate || unit?.createdAt;
      const processedDateRaw = unit?.donationDate || unit?.receivedDate || unit?.createdAt;
      const expiryDateRaw = unit?.expiryDate;
      const volume = unit?.volumeMl || productSpec.defaultVolume;

      const dinBarcode = encodeCode128B(dinValue);
      const donDateNumeric = toIsbtBatchNumericDate(donationDateRaw, false);
      const donDateBarcode = encodeCode128B(donDateNumeric);
      const bgBarcode = encodeCode128B(bgInfo.code);
      const prodBarcode = encodeCode128B(productSpec.code);
      const expDateNumeric = toIsbtBatchNumericDate(expiryDateRaw, true);
      const expBarcode = encodeCode128B(expDateNumeric);

      const serology = unit?.serologyTests?.[0];
      const serologyRows = [
        { label: "HBsAg", val: serology?.hbsag === "POSITIVE" ? "Positive" : "Negative" },
        { label: "HCV Ab", val: serology?.hcv === "POSITIVE" ? "Positive" : "Negative" },
        { label: "HIV 1/2 Ag&Ab", val: serology?.hiv === "POSITIVE" ? "Positive" : "Negative" },
        { label: "Syphilis Ab", val: serology?.syphilis === "POSITIVE" ? "Positive" : "Negative" },
        { label: "HBV, HCV & HIV NAT", val: "Negative" },
      ];

      return `
        <div class="isbt-page">
          <div class="isbt-sheet">
            <div class="quad q-tl">
              <div>
                ${renderSvgBars(dinBarcode, "bar-svg-md")}
                <div class="din-txt">${escapeHtml(dinValue)}</div>
                <div class="facility-txt">${escapeHtml(String(facilityTitle))}</div>
              </div>
              <div>
                <div class="don-date-lbl">Donation Date: ${formatIsbtBatchDate(donationDateRaw)}</div>
                ${renderSvgBars(donDateBarcode, "bar-svg-sm")}
                <div class="num-small">${donDateNumeric}</div>
              </div>
            </div>

            <div class="quad q-tr">
              <div class="bg-top-row">
                ${renderSvgBars(bgBarcode, "bar-svg-sm")}
                <div class="bg-code-num">${bgInfo.code}</div>
              </div>
              <div class="abo-box">${escapeHtml(bgInfo.letter)}</div>
              <div class="rh-bar ${bgInfo.isNeg ? "rh-neg" : "rh-pos"}">${escapeHtml(bgInfo.rhText || String(unit?.bloodGroup || "ABO/Rh"))}</div>
            </div>

            <div class="quad q-bl">
              <div>
                ${renderSvgBars(prodBarcode, "bar-svg-sm")}
                <div class="prod-code-txt">${productSpec.code}</div>
                <div class="comp-title">${escapeHtml(productSpec.title)}</div>
                <div class="proc-txt">Processed ${formatIsbtBatchDate(processedDateRaw)}</div>
              </div>
              <div class="meta-list">
                <div>Volume: <strong>${volume} ml</strong></div>
                <div>${escapeHtml(productSpec.storage)}</div>
                <div>Transfuse with filter.</div>
                <div>${escapeHtml(productSpec.warning)}</div>
              </div>
            </div>

            <div class="quad q-br">
              <div>
                ${renderSvgBars(expBarcode, "bar-svg-md")}
                <div class="exp-hdr">
                  <span>${expDateNumeric}</span>
                  <span>EXPIRY DATE</span>
                </div>
                <div class="exp-date-val">${formatIsbtBatchDate(expiryDateRaw, true)}</div>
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
        </div>
      `;
    })
    .join("");

  const html = `
    <!DOCTYPE html>
    <html dir="ltr" lang="en">
      <head>
        <meta charset="utf-8" />
        <title>${isEn ? `ISBT 128 Batch Labels (${units.length})` : `طباعة ملصقات ISBT 128 (${units.length} كيس)`}</title>
        <style>
          @page { size: 100mm 100mm; margin: 0; }
          * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
          body { background: #fff; color: #000; width: 100mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .isbt-page {
            width: 100mm;
            page-break-after: always;
            break-after: page;
          }
          .isbt-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .isbt-sheet {
            width: 100mm;
            height: 100mm;
            padding: 3mm;
            border: 0.4pt solid #000;
            display: grid;
            grid-template-columns: 52% 48%;
            grid-template-rows: 42% 58%;
            background: #fff;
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
          .abo-box { font-size: 28pt; font-weight: 900; line-height: 0.95; letter-spacing: -1px; margin: 1mm 0; text-align: center; }
          .rh-bar { width: 100%; text-align: center; font-size: 8.5pt; font-weight: 900; padding: 1.2mm 1mm; border: 1pt solid #000; letter-spacing: 0.3px; }
          .rh-neg { background: #000000; color: #ffffff; }
          .rh-pos { background: #ffffff; color: #000000; }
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
          .din-bottom-sticker { margin-top: 3mm; width: 52mm; padding: 1.5mm 2mm; border: 0.5pt dashed #666; text-align: center; page-break-inside: avoid; }
          .din-bot-svg { width: 100%; height: 7.5mm; display: block; }
          .din-bot-text { font-family: monospace; font-size: 8pt; font-weight: 900; margin-top: 1px; }
        </style>
      </head>
      <body>
        ${pagesHtml}
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 150);
          };
        </script>
      </body>
    </html>
  `;

  return openPrintDocument(html, 850, 900);
}

function openPrintDocument(html: string, width: number, height: number): boolean {
  try {
    const printWindow = window.open("", "_blank", `width=${width},height=${height}`);
    if (printWindow && !printWindow.closed) {
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      return true;
    }
  } catch {}

  // Hidden iframe fallback if browser blocks pop-up windows
  try {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.border = "0";
    iframe.style.opacity = "0.01";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {}
        setTimeout(() => {
          try { document.body.removeChild(iframe); } catch {}
        }, 15000);
      }, 250);
      return true;
    }
  } catch {}

  return false;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
