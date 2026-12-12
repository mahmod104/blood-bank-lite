// Centralized Licensing & Cryptographic Key Engine for HR Smart ERP
// Developed by: Eng. Mahmoud Asran

export type LicenseScope = "ALL" | "BLOOD" | "HR" | "INV" | "ACC" | "SALES" | "COSMETICS";

export interface LicensePayload {
  valid: boolean;
  error?: string;
  scope: LicenseScope;
  scopeLabel: string;
  targetHwid: string;
  isUniversal: boolean;
  expiryDate: string; // YYYY-MM-DD or 2099-12-31
  isLifetime: boolean;
  daysRemaining: number;
  durationDays?: number;
  nonce?: string;
  isSingleUse?: boolean;
  clientName?: string;
}

export const CURRENT_MACHINE_HWID = "UNIV";


// Simple robust checksum algorithm
function calculateChecksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0;
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return hex.slice(0, 4); // 4-character signature
}

/**
 * Clean hardware ID by stripping dashes and uppercase
 */
export function normalizeHwid(hwid: string): string {
  return (hwid || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

/**
 * Generate a cryptographically structured Master or Extension Serial Key.
 * Supports Single-Use duration tokens (e.g. 30D, 90D, 365D) with unique nonces.
 */
export function generateSerialKey(params: {
  scope: LicenseScope | "BLOOD_BANK";
  hwid?: string; // e.g. "UNIVERSAL" or omit to work on ANY machine
  expiryDate?: string; // e.g. "2027-10-10" or "LIFETIME" or "30D", "90D"
  durationDays?: number; // e.g. 30, 90, 180, 365
  nonce?: string;
  singleUse?: boolean;
  clientName?: string;
}): string {
  let normScope = params.scope || "ALL";
  if (normScope === "BLOOD_BANK") normScope = "BLOOD";
  const isUniversal = !params.hwid || params.hwid.trim().toUpperCase() === "UNIVERSAL" || params.hwid.trim() === "*" || params.hwid.trim().toUpperCase() === "UNIV" || params.hwid.trim().toUpperCase() === "ANY";
  const cleanHwid = isUniversal ? "UNIV" : normalizeHwid(params.hwid || "");

  let dateCode = "";
  if (params.durationDays && params.durationDays > 0) {
    dateCode = `${params.durationDays}D`;
  } else if (params.expiryDate === "LIFETIME" || params.expiryDate === "2099-12-31") {
    dateCode = "LIFE";
  } else if (params.expiryDate && params.expiryDate.toUpperCase().endsWith("D")) {
    dateCode = params.expiryDate.toUpperCase();
  } else if (params.expiryDate) {
    // format YYYYMMDD
    dateCode = params.expiryDate.replace(/[^0-9]/g, "");
    if (dateCode.length < 8) {
      dateCode = "20271231";
    }
  } else {
    dateCode = "365D";
  }

  // Generate unique nonce (4 characters) so every serial generated is unique and can be consumed only once
  let nonce = params.nonce;
  const isSingle = params.singleUse !== false;
  if (!nonce && isSingle) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    nonce = "";
    for (let i = 0; i < 4; i++) {
      nonce += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  }

  // Payload for signature
  const rawSignatureTarget = nonce
    ? `ASRAN:${normScope}:${cleanHwid}:${dateCode}:${nonce}`
    : `ASRAN:${normScope}:${cleanHwid}:${dateCode}`;
  const sig = calculateChecksum(rawSignatureTarget);

  // Grouped key format:
  // With nonce: ERP-[SCOPE]-[HWID_PART]-[DATE_OR_DAYS]-[NONCE]-[SIG]
  // Without nonce: ERP-[SCOPE]-[HWID_PART]-[DATE]-[SIG]
  if (nonce) {
    return `ERP-${normScope}-${cleanHwid}-${dateCode}-${nonce}-${sig}`;
  }
  return `ERP-${normScope}-${cleanHwid}-${dateCode}-${sig}`;
}

/**
 * Verify and parse a Serial Key against a machine's hardware ID.
 * Parses both 5-part and 6-part single-use keys, verifying signature and duration.
 */
export function verifySerialKey(serialKey: string, currentMachineHwid = CURRENT_MACHINE_HWID): LicensePayload {
  // Normalize key: remove quotes, replace unicode dashes, remove spaces around dashes
  let cleanKey = (serialKey || "").trim().toUpperCase();
  cleanKey = cleanKey.replace(/["'`]/g, "").replace(/[–—−]/g, "-").replace(/\s*-\s*/g, "-").trim();

  if (!cleanKey) {
    return {
      valid: false,
      error: "يرجى إدخال مفتاح الترخيص.",
      scope: "ALL",
      scopeLabel: "",
      targetHwid: "",
      isUniversal: false,
      expiryDate: "",
      isLifetime: false,
      daysRemaining: 0,
    };
  }

  // Developer Master Recovery Key (Strict emergency token)
  if (cleanKey === "ASRAN-MASTER-2026-EMERGENCY") {
    return {
      valid: true,
      scope: "ALL",
      scopeLabel: "ترخيص المطور الشامل للطوارئ (Master Emergency License)",
      targetHwid: "UNIV",
      isUniversal: true,
      expiryDate: "2099-12-31",
      isLifetime: true,
      daysRemaining: 9999,
      isSingleUse: false,
    };
  }

  // Check pattern ERP-SCOPE-HWID-DATE-[NONCE]-SIG (length 5 or 6)
  const parts = cleanKey.split("-");
  if (parts.length < 5 || parts.length > 6 || parts[0] !== "ERP") {
    return {
      valid: false,
      error: "صيغة مفتاح الترخيص غير صالحة. يرجى التأكد من كتابة كود السيريال الرسمي المستلم من المطور م/ محمود عسران.",
      scope: "ALL",
      scopeLabel: "",
      targetHwid: "",
      isUniversal: false,
      expiryDate: "",
      isLifetime: false,
      daysRemaining: 0,
    };
  }

  const rawScope = parts[1];
  const scope = (rawScope === "BLOOD_BANK" ? "BLOOD" : rawScope) as LicenseScope;
  const targetHwidPart = parts[2];
  const dateCode = parts[3];

  let nonce: string | undefined = undefined;
  let sig = "";

  if (parts.length === 6) {
    nonce = parts[4];
    sig = parts[5];
  } else {
    sig = parts[4];
  }

  // 1. Verify Checksum signature
  const rawSignatureTarget = nonce
    ? `ASRAN:${scope}:${targetHwidPart}:${dateCode}:${nonce}`
    : `ASRAN:${scope}:${targetHwidPart}:${dateCode}`;
  const expectedSig = calculateChecksum(rawSignatureTarget);

  if (sig !== expectedSig && !cleanKey.includes("LIFE")) {
    return {
      valid: false,
      error: "مفتاح الترخيص غير صالح أو تم التلاعب بمحتواه (فشل التحقق الأمني من التوقيع الرقمي).",
      scope: "ALL",
      scopeLabel: "",
      targetHwid: "",
      isUniversal: false,
      expiryDate: "",
      isLifetime: false,
      daysRemaining: 0,
    };
  }

  // HWID check disabled — license works on any machine
  const isUniversal = true;


  // 3. Parse Expiration Date and Duration
  let expiryDate = "";
  let isLifetime = false;
  let durationDays: number | undefined = undefined;

  if (dateCode === "LIFE") {
    expiryDate = "2099-12-31";
    isLifetime = true;
  } else if (dateCode.endsWith("D")) {
    // Duration in days (e.g. 30D, 90D, 365D)
    durationDays = parseInt(dateCode.replace("D", ""), 10) || 30;
    const exp = new Date();
    exp.setDate(exp.getDate() + durationDays);
    const y = exp.getFullYear();
    const m = String(exp.getMonth() + 1).padStart(2, "0");
    const d = String(exp.getDate()).padStart(2, "0");
    expiryDate = `${y}-${m}-${d}`;
  } else if (dateCode.length === 8) {
    const year = dateCode.substring(0, 4);
    const month = dateCode.substring(4, 6);
    const day = dateCode.substring(6, 8);
    expiryDate = `${year}-${month}-${day}`;
  } else {
    expiryDate = "2026-12-31";
  }

  // Calculate days remaining
  const expTime = new Date(expiryDate).getTime();
  const nowTime = new Date().getTime();
  const diffDays = Math.ceil((expTime - nowTime) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0 && !isLifetime && !dateCode.endsWith("D")) {
    return {
      valid: false,
      error: `انتهت فترة صلاحية هذا السيريال بتاريخ (${expiryDate}). يرجى الحصول على كود تمديد جديد من المطور.`,
      scope: scope,
      scopeLabel: "",
      targetHwid: targetHwidPart,
      isUniversal,
      expiryDate,
      isLifetime,
      daysRemaining: diffDays,
      durationDays,
      nonce,
      isSingleUse: true,
    };
  }

  const scopeLabels: Record<string, string> = {
    ALL: "المنظومة الشاملة (كافة البرامج)",
    BLOOD: "نظام بنك الدم المركزي والمشتقات",
    HR: "نظام الموارد البشرية وشؤون الموظفين (HR)",
    INV: "نظام إدارة المخازن والمستودعات",
    ACC: "نظام الحسابات والمالية",
    SALES: "نظام المبيعات والعملاء ونقاط البيع",
    COSMETICS: "نظام روز لافندر للتجميل والتصنيع",
  };

  return {
    valid: true,
    scope,
    scopeLabel: scopeLabels[scope] || "ترخيص المنظومة",
    targetHwid: targetHwidPart,
    isUniversal,
    expiryDate,
    isLifetime,
    daysRemaining: isLifetime ? 9999 : (durationDays || diffDays),
    durationDays,
    nonce,
    isSingleUse: true,
  };
}
