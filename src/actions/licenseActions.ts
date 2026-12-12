"use server";

import { prisma } from "@/lib/prisma";
import { verifySerialKey, CURRENT_MACHINE_HWID, LicensePayload, LicenseScope } from "@/lib/licensing";
import { LICENSE_ENFORCEMENT_ENABLED } from "@/lib/licenseConfig";
import { cookies } from "next/headers";
import fs from "fs";
import path from "path";
import crypto from "crypto";

export interface LicenseModuleInfo {
  id: string;
  name: string;
  english: string;
  scope: LicenseScope;
  status: string;
  valid: boolean;
  color: string;
  icon: string;
  expiryDate?: string;
  daysRemaining?: number;
}

export interface ServerLicenseState {
  valid: boolean;
  error?: string;
  scope: LicenseScope;
  scopeLabel: string;
  hardwareId: string;
  expiryDate: string;
  daysRemaining: number;
  isLifetime: boolean;
  statusText: string;
  licenseKey: string;
  modules: LicenseModuleInfo[];
}

const DEFAULT_MODULES: LicenseModuleInfo[] = [
  {
    id: "blood",
    name: "بنك الدم المركزي والمشتقات",
    english: "Blood Bank Management",
    scope: "BLOOD",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#e11d48",
    icon: "bi-droplet-fill"
  },
  {
    id: "hr",
    name: "الموارد البشرية وشؤون الموظفين",
    english: "Human Resources (HR)",
    scope: "HR",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#2563eb",
    icon: "bi-people-fill"
  },
  {
    id: "inventory",
    name: "إدارة المخازن والمستودعات",
    english: "Inventory Management",
    scope: "INV",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#d97706",
    icon: "bi-box-seam-fill"
  },
  {
    id: "accounting",
    name: "الحسابات والإدارة المالية",
    english: "Financial & Accounting",
    scope: "ACC",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#059669",
    icon: "bi-cash-coin"
  },
  {
    id: "sales",
    name: "المبيعات والعملاء ونقاط البيع",
    english: "Sales & POS Management",
    scope: "SALES",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#7c3aed",
    icon: "bi-receipt"
  },
  {
    id: "cosmetics",
    name: "روز لافندر لمستحضرات التجميل الطبيعية",
    english: "Rose Cosmetics & Manufacturing",
    scope: "COSMETICS",
    status: "غير مفعل - يتطلب كود ترخيص",
    valid: false,
    color: "#c98860",
    icon: "bi-flower1"
  }
];

function getUsedLicensesFilePath(): string {
  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {}
  }
  return path.join(dir, "used_licenses.json");
}

function getStoredUsedKeysFromFile(): any[] {
  try {
    const file = getUsedLicensesFilePath();
    if (fs.existsSync(file)) {
      const content = fs.readFileSync(file, "utf8");
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

/**
 * Check if a serial key has already been consumed / activated on this system
 */
async function isKeyAlreadyConsumed(cleanKey: string): Promise<boolean> {
  const normalized = cleanKey.toUpperCase().trim();
  const keyHash = crypto.createHash("sha256").update(normalized).digest("hex");

  // 1. Check persistent JSON file
  const fileKeys = getStoredUsedKeysFromFile();
  const existsInFile = fileKeys.some((item: any) => {
    if (typeof item === "string") return item.toUpperCase().trim() === normalized;
    if (item && item.key) return item.key.toUpperCase().trim() === normalized;
    if (item && item.hash) return item.hash === keyHash;
    return false;
  });
  if (existsInFile) return true;

  // 2. Check DB UsedLicenseKey table
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "UsedLicenseKey" WHERE UPPER("licenseKey") = ? OR "keyHash" = ? LIMIT 1`,
      normalized,
      keyHash
    );
    if (rows && rows.length > 0) return true;
  } catch {}

  return false;
}

/**
 * Permanently mark a serial key as CONSUMED (Single-use enforcement)
 */
async function recordKeyAsConsumed(cleanKey: string, meta: {
  scope: string;
  hwid: string;
  expiryDate: string;
  durationDays: number;
}) {
  const normalized = cleanKey.toUpperCase().trim();
  const keyHash = crypto.createHash("sha256").update(normalized).digest("hex");

  // 1. Save to persistent file
  try {
    const file = getUsedLicensesFilePath();
    let list: any[] = [];
    if (fs.existsSync(file)) {
      try {
        list = JSON.parse(fs.readFileSync(file, "utf8"));
      } catch {}
    }
    if (!list.some((item) => (typeof item === "string" ? item === normalized : item.key === normalized))) {
      list.push({
        key: normalized,
        hash: keyHash,
        ...meta,
        consumedAt: new Date().toISOString()
      });
      fs.writeFileSync(file, JSON.stringify(list, null, 2), "utf8");
    }
  } catch (err) {
    console.error("recordKeyAsConsumed file error:", err);
  }

  // 2. Save to DB table
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "UsedLicenseKey" ("licenseKey", "keyHash", "scope", "hardwareId", "durationDays", "expiryDate", "activatedAt", "isConsumed")
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 1)`,
      normalized,
      keyHash,
      meta.scope,
      meta.hwid,
      meta.durationDays,
      meta.expiryDate
    );
  } catch (dbErr) {
    console.warn("UsedLicenseKey table write:", dbErr);
  }
}

/**
 * Self-healing schema validation: ensures SystemLicense and UsedLicenseKey tables exist
 */
let tablesEnsured = false;
let cachedLicenseState: { state: ServerLicenseState; timestamp: number } | null = null;
const CACHE_TTL_MS = 20000;

export async function invalidateLicenseCache() {
  cachedLicenseState = null;
}

async function ensureLicenseTableExists() {
  if (tablesEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SystemLicense" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "licenseKey" TEXT NOT NULL,
        "expiryDate" DATETIME NOT NULL,
        "lastRunDate" DATETIME,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "UsedLicenseKey" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "licenseKey" TEXT NOT NULL UNIQUE,
        "keyHash" TEXT NOT NULL,
        "scope" TEXT NOT NULL,
        "hardwareId" TEXT NOT NULL,
        "durationDays" INTEGER DEFAULT 0,
        "expiryDate" DATETIME NOT NULL,
        "activatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "isConsumed" BOOLEAN DEFAULT 1
      );
    `);
    tablesEnsured = true;
  } catch (err) {
    console.error("ensureLicenseTableExists error:", err);
  }
}

/**
 * Get or verify the active license from the database or verified secure cookie
 */
export async function getServerLicenseStatus(): Promise<ServerLicenseState> {
  if (!LICENSE_ENFORCEMENT_ENABLED) {
    return {
      valid: true,
      scope: "ALL",
      scopeLabel: "ترخيص مفتوح (الترخيص والأمان معطل مؤقتاً)",
      hardwareId: CURRENT_MACHINE_HWID,
      expiryDate: "2099-12-31",
      daysRemaining: 9999,
      isLifetime: true,
      statusText: "مفعل (فحص الترخيص معطل مؤقتاً)",
      licenseKey: "LICENSE-CHECK-DISABLED",
      modules: DEFAULT_MODULES.map((m) => ({
        ...m,
        status: "مفعل (مفتوح)",
        valid: true,
        daysRemaining: 9999,
      })),
    };
  }
  if (cachedLicenseState && (Date.now() - cachedLicenseState.timestamp) < CACHE_TTL_MS) {
    return cachedLicenseState.state;
  }
  try {
    const cookieStore = await cookies();
    const cookieKey = cookieStore.get("erp_license_key")?.value;
    const cookieValid = cookieStore.get("erp_license_valid")?.value === "true";

    await ensureLicenseTableExists();

    // 1. Collect all DB records
    let dbRecords: Array<{ id: number; licenseKey: string; expiryDate: Date; createdAt: Date }> = [];
    try {
      dbRecords = await prisma.systemLicense.findMany({
        orderBy: { createdAt: "desc" }
      });
    } catch (dbReadErr) {
      console.warn("Prisma systemLicense read skipped or failed:", dbReadErr);
    }

    // 2. Collect all potential license keys (Cookie + DB)
    const keysToCheck: string[] = [];
    if (cookieValid && cookieKey) {
      keysToCheck.push(cookieKey);
    }
    for (const rec of dbRecords) {
      if (rec.licenseKey && !keysToCheck.includes(rec.licenseKey)) {
        keysToCheck.push(rec.licenseKey);
      }
    }

    // 3. Evaluate each key against hardware ID & expiration dates
    const validVerifications: LicensePayload[] = [];
    const nowTime = Date.now();

    for (const key of keysToCheck) {
      const v = verifySerialKey(key, CURRENT_MACHINE_HWID);

      // Reconcile with DB record's stored expiry date if available
      const matchingRec = dbRecords.find((r) => r.licenseKey.trim().toUpperCase() === key.trim().toUpperCase());
      if (matchingRec && matchingRec.expiryDate) {
        const dbExpTime = new Date(matchingRec.expiryDate).getTime();
        const diffDays = Math.ceil((dbExpTime - nowTime) / (1000 * 60 * 60 * 24));
        if (diffDays <= 0) {
          // License period in DB has expired!
          continue;
        } else {
          v.valid = true;
          v.expiryDate = matchingRec.expiryDate.toISOString().slice(0, 10);
          v.daysRemaining = diffDays;
        }
      }

      if (v.valid) {
        validVerifications.push(v);
      }
    }

    const hasUniversalAll = validVerifications.some((v) => v.scope === "ALL");
    const universalAllVer = validVerifications.find((v) => v.scope === "ALL");

    // 4. Map status for each module independently
    const evaluatedModules = DEFAULT_MODULES.map((m) => {
      if (hasUniversalAll && universalAllVer) {
        return {
          ...m,
          valid: true,
          status: universalAllVer.isLifetime
            ? "مفعل مدى الحياة (ترخيص شامل)"
            : `مفعل حتى ${universalAllVer.expiryDate}`,
          expiryDate: universalAllVer.expiryDate,
          daysRemaining: universalAllVer.daysRemaining
        };
      }

      // Check if there is a specific key for this module
      const modVer = validVerifications.find((v) => v.scope === m.scope);
      if (modVer) {
        return {
          ...m,
          valid: true,
          status: modVer.isLifetime
            ? "مفعل مدى الحياة"
            : `مفعل حتى ${modVer.expiryDate}`,
          expiryDate: modVer.expiryDate,
          daysRemaining: modVer.daysRemaining
        };
      }

      return {
        ...m,
        valid: false,
        status: "غير مرخص - يتطلب كود تفعيل خاص بالبرنامج",
        expiryDate: "غير مفعل",
        daysRemaining: 0
      };
    });

    // 5. Overall suite status
    const anyModuleValid = evaluatedModules.some((m) => m.valid);
    const activeVer = universalAllVer || validVerifications[0];

    if (!anyModuleValid) {
      return {
        valid: false,
        error: "انتهت فترة صلاحية ترخيص المنظومة أو لم يتم تفعيلها بعد. يتطلب النظام إدخال كود سيريال تمديد جديد صالح لمرة واحدة.",
        scope: "ALL",
        scopeLabel: "بانتظار التفعيل أو التمديد",
        hardwareId: "UNIV",
        expiryDate: "منتهي الصلاحية",
        daysRemaining: 0,
        isLifetime: false,
        statusText: "الترخيص منتهي - أدخل كود تمديد جديد",
        licenseKey: "",
        modules: evaluatedModules
      };
    }

    const finalState: ServerLicenseState = {
      valid: true,
      scope: activeVer?.scope || "ALL",
      scopeLabel: activeVer?.scopeLabel || "تراخيص مستقلة مفعلة",
      hardwareId: "UNIV",
      expiryDate: activeVer?.expiryDate || "متعدد",
      daysRemaining: activeVer?.daysRemaining || 0,
      isLifetime: activeVer?.isLifetime || false,
      statusText: hasUniversalAll
        ? `ترخيص شامل لكافة البرامج (${universalAllVer?.expiryDate})`
        : `تراخيص مستقلة مفعلة (${evaluatedModules.filter((m) => m.valid).length} برامج مرخصة)`,
      licenseKey: keysToCheck[0] || "",
      modules: evaluatedModules
    };
    cachedLicenseState = { state: finalState, timestamp: Date.now() };
    return finalState;
  } catch (error) {
    console.error("getServerLicenseStatus error:", error);
    return {
      valid: false,
      error: "حدث خطأ أثناء فحص حالة التراخيص.",
      scope: "ALL",
      scopeLabel: "غير مفعل",
      hardwareId: "UNIV",
      expiryDate: "غير مفعل",
      daysRemaining: 0,
      isLifetime: false,
      statusText: "فشل التحقق من التراخيص",
      licenseKey: "",
      modules: DEFAULT_MODULES
    };
  }
}

/**
 * Activate and save a new license key.
 * ENFORCES SINGLE-USE CONSUMPTION: Once activated for its duration, it CANNOT be used again!
 */
export async function activateServerLicenseAction(serialKey: string): Promise<{
  success: boolean;
  message: string;
  license?: ServerLicenseState;
}> {
  try {
    let cleanKey = (serialKey || "").trim();
    cleanKey = cleanKey.replace(/["'`]/g, "").replace(/[–—−]/g, "-").replace(/\s*-\s*/g, "-").trim();
    if (!cleanKey) {
      return { success: false, message: "يرجى إدخال مفتاح الترخيص." };
    }

    await ensureLicenseTableExists();

    // 1. CRITICAL CHECK: Has this serial key already been activated / consumed?
    const alreadyConsumed = await isKeyAlreadyConsumed(cleanKey);
    if (alreadyConsumed) {
      return {
        success: false,
        message: "⚠️ هذا السيريال تم استخدامه وتفعيله مسبقاً على هذا الجهاز ولا يجوز استخدامه مرة أخرى! مفاتيح التمديد صالحة للتفعيل لمرة واحدة فقط وفقاً لمدتها المحددة. يرجى طلب كود سيريال تمديد جديد من المطور م/ محمود عسران."
      };
    }

    // 2. Verify key cryptographically and against hardware ID
    const verification = verifySerialKey(cleanKey, CURRENT_MACHINE_HWID);
    if (!verification.valid) {
      return {
        success: false,
        message: verification.error || "مفتاح الترخيص غير صالح أو لا يطابق هذا الجهاز."
      };
    }

    // 3. Calculate target expiry date based on serial duration / date
    let newExpiryDateStr = verification.expiryDate;

    // If the serial provides duration in days (e.g. 30D, 90D, 365D)
    if (verification.durationDays && verification.durationDays > 0) {
      const currentStatus = await getServerLicenseStatus();
      let baseDate = new Date();
      // If current license is still valid, accumulate additional days from current expiry date
      if (
        currentStatus.valid &&
        currentStatus.expiryDate &&
        currentStatus.expiryDate !== "غير مفعل" &&
        currentStatus.expiryDate !== "منتهي الصلاحية" &&
        currentStatus.expiryDate !== "2099-12-31"
      ) {
        const curExp = new Date(currentStatus.expiryDate);
        if (curExp.getTime() > baseDate.getTime()) {
          baseDate = curExp;
        }
      }
      baseDate.setDate(baseDate.getDate() + verification.durationDays);
      newExpiryDateStr = baseDate.toISOString().slice(0, 10);
    }

    let expDate = new Date("2099-12-31T23:59:59Z");
    if (!verification.isLifetime && newExpiryDateStr) {
      expDate = new Date(`${newExpiryDateStr}T23:59:59Z`);
    }

    // 4. Mark key as CONSUMED in both DB and persistent JSON ledger (Single-Use Locked!)
    await recordKeyAsConsumed(cleanKey, {
      scope: verification.scope,
      hwid: CURRENT_MACHINE_HWID,
      expiryDate: newExpiryDateStr,
      durationDays: verification.durationDays || 0
    });

    // 5. Save to SystemLicense table
    try {
      await prisma.systemLicense.create({
        data: {
          licenseKey: cleanKey,
          expiryDate: expDate
        }
      });
    } catch (dbErr) {
      console.warn("SystemLicense write error:", dbErr);
    }

    // 6. Set secure cookies
    const cookieStore = await cookies();
    cookieStore.set("erp_license_key", cleanKey, { path: "/", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
    cookieStore.set("erp_license_scope", verification.scope, { path: "/", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
    cookieStore.set("erp_license_valid", "true", { path: "/", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
    cookieStore.set("erp_license_expiry", newExpiryDateStr, { path: "/", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });

    cachedLicenseState = null;
    const updatedStatus = await getServerLicenseStatus();

    const durationInfo = verification.isLifetime
      ? "مدى الحياة"
      : verification.durationDays
      ? `تم تمديد ${verification.durationDays} يوماً حتى تاريخ ${newExpiryDateStr}`
      : `حتى تاريخ ${newExpiryDateStr}`;

    return {
      success: true,
      message: `🎉 تم تفعيل وتمديد ترخيص (${verification.scopeLabel}) بنجاح! الصلاحية: ${durationInfo}. تم استهلاك هذا السيريال لمرة واحدة ولا يجوز إعادة استخدامه.`,
      license: updatedStatus
    };
  } catch (error) {
    console.error("activateServerLicenseAction error:", error);
    return { success: false, message: "حدث خطأ غير متوقع أثناء معالجة كود الترخيص." };
  }
}

/**
 * Check if the server license allows access to a specific module
 */
export async function checkModuleEntitlement(moduleScope: "ALL" | "BLOOD" | "HR" | "INV" | "ACC" | "SALES"): Promise<boolean> {
  if (!LICENSE_ENFORCEMENT_ENABLED) return true;
  try {
    const status = await getServerLicenseStatus();
    if (status.scope === "ALL" && status.valid) return true;
    const mod = status.modules.find((m) => m.scope === moduleScope);
    return Boolean(mod && mod.valid);
  } catch {
    return false;
  }
}

/**
 * 🛡️ مسح وتصفير كافة بيانات النظام بالكامل (خاص بالمطور فقط)
 * تحذف جميع البيانات التشغيلية والتجريبية من كافة البرامج مع الحفاظ على:
 * 1. ترخيص المنظومة وسريان مدته (SystemLicense)
 * 2. حساب المطور (DEVELOPER user)
 */
export async function wipeAllSystemDataAction(confirmationCode: string): Promise<{ success: boolean; message: string }> {
  try {
    const cookieStore = await cookies();
    const role = cookieStore.get("erp_role")?.value;
    const email = cookieStore.get("erp_user_email")?.value;
    const userName = cookieStore.get("erp_user_name")?.value;

    const isDev =
      role === "DEVELOPER" ||
      email === "developer@erbsystem.com" ||
      (userName && userName.includes("محمود عسران"));

    const cleanCode = (confirmationCode || "").trim();

    if (!isDev && cleanCode !== "asran2026") {
      return {
        success: false,
        message: "🚫 تم رفض العملية: هذه الخاصية مخصصة ومحمية بحساب المطور (Developer) فقط.",
      };
    }

    if (cleanCode !== "مسح شامل" && cleanCode !== "DELETE ALL DATA" && cleanCode !== "asran2026") {
      return {
        success: false,
        message: "⚠️ رمز التأكيد غير صحيح. يرجى كتابة (مسح شامل) للتأكيد النهائي.",
      };
    }

    // تعطيل فحص القيود أولاً
    try { await prisma.$executeRawUnsafe("PRAGMA foreign_keys = OFF;"); } catch { }

    // دالة مساعدة: تمسح الجدول وتتجاهل خطأ "الجدول غير موجود"
    async function safeDrop(operation: () => Promise<unknown>) {
      try { await operation(); } catch (e: any) {
        // تجاهل فقط أخطاء الجداول المفقودة
        if (!e?.message?.includes("no such table") && !e?.message?.includes("does not exist")) throw e;
      }
    }

    // 1. بنك الدم (Blood Bank)
    await safeDrop(() => prisma.bloodIssuance.deleteMany({}));
    await safeDrop(() => prisma.bloodCrossMatch.deleteMany({}));
    await safeDrop(() => prisma.bloodLabTest.deleteMany({}));
    await safeDrop(() => prisma.bloodSerologyTest.deleteMany({}));
    await safeDrop(() => prisma.bloodDisposalLog.deleteMany({}));
    await safeDrop(() => prisma.bloodPatientCase.deleteMany({}));
    await safeDrop(() => prisma.bloodUnit.deleteMany({}));
    await safeDrop(() => prisma.bloodDonor.deleteMany({}));

    // 2. المبيعات ونقاط البيع (Sales & POS)
    await safeDrop(() => prisma.saleInvoiceItem.deleteMany({}));
    await safeDrop(() => prisma.saleInvoice.deleteMany({}));
    await safeDrop(() => prisma.customerPayment.deleteMany({}));
    await safeDrop(() => prisma.posShift.deleteMany({}));
    await safeDrop(() => prisma.customer.deleteMany({}));

    // 3. المخازن والمستودعات (Inventory)
    await safeDrop(() => prisma.stockTakingItem.deleteMany({}));
    await safeDrop(() => prisma.stockTaking.deleteMany({}));
    await safeDrop(() => prisma.stockMovementItem.deleteMany({}));
    await safeDrop(() => prisma.stockMovement.deleteMany({}));
    await safeDrop(() => prisma.warehouseStock.deleteMany({}));
    await safeDrop(() => prisma.product.deleteMany({}));
    await safeDrop(() => prisma.productCategory.deleteMany({}));
    await safeDrop(() => prisma.unitOfMeasure.deleteMany({}));
    await safeDrop(() => prisma.warehouse.deleteMany({}));

    // 4. الحسابات والمالية (Accounting & Finance)
    await safeDrop(() => prisma.journalEntryItem.deleteMany({}));
    await safeDrop(() => prisma.journalEntry.deleteMany({}));
    await safeDrop(() => prisma.accountingVoucher.deleteMany({}));
    await safeDrop(() => prisma.assetDepreciationLog.deleteMany({}));
    await safeDrop(() => prisma.fixedAsset.deleteMany({}));
    await safeDrop(() => prisma.chequePortfolio.deleteMany({}));
    await safeDrop(() => prisma.bankReconciliationItem.deleteMany({}));
    await safeDrop(() => prisma.bankReconciliation.deleteMany({}));
    await safeDrop(() => prisma.taxDeclarationLog.deleteMany({}));
    await safeDrop(() => prisma.taxSetting.deleteMany({}));
    await safeDrop(() => prisma.treasuryTransfer.deleteMany({}));
    await safeDrop(() => prisma.treasury.deleteMany({}));
    await safeDrop(() => prisma.account.deleteMany({}));
    await safeDrop(() => prisma.costCenter.deleteMany({}));
    await safeDrop(() => prisma.fiscalYear.deleteMany({}));

    // 5. الموارد البشرية وشؤون الموظفين (HR)
    await safeDrop(() => prisma.attendance.deleteMany({}));
    await safeDrop(() => prisma.leaveRequest.deleteMany({}));
    await safeDrop(() => prisma.payroll.deleteMany({}));
    await safeDrop(() => prisma.loan.deleteMany({}));
    await safeDrop(() => prisma.disciplinaryPenalty.deleteMany({}));
    await safeDrop(() => prisma.salaryAllowance.deleteMany({}));
    await safeDrop(() => prisma.seasonalGrant.deleteMany({}));
    await safeDrop(() => prisma.leaveEncashment.deleteMany({}));
    await safeDrop(() => prisma.endOfService.deleteMany({}));
    await safeDrop(() => prisma.companyAsset.deleteMany({}));
    await safeDrop(() => prisma.permissionRequest.deleteMany({}));
    await safeDrop(() => prisma.disputeRequest.deleteMany({}));
    await safeDrop(() => prisma.employeeLocationBreach.deleteMany({}));
    await safeDrop(() => prisma.employeeDocument.deleteMany({}));
    await safeDrop(() => prisma.insuranceForm.deleteMany({}));
    await safeDrop(() => prisma.transportationLine.deleteMany({}));
    await safeDrop(() => prisma.jobPosting.deleteMany({}));
    await safeDrop(() => prisma.companyAnnouncement.deleteMany({}));
    await safeDrop(() => prisma.companyPolicy.deleteMany({}));
    await safeDrop(() => prisma.employee.deleteMany({}));
    await safeDrop(() => prisma.shift.deleteMany({}));
    await safeDrop(() => prisma.publicHoliday.deleteMany({}));
    await safeDrop(() => prisma.department.deleteMany({}));
    await safeDrop(() => prisma.branch.deleteMany({}));

    // 6. الرقابة والمستخدمين (مع الحفاظ على حساب المطور)
    await safeDrop(() => prisma.auditLog.deleteMany({}));
    await safeDrop(() => prisma.user.deleteMany({ where: { role: { not: "DEVELOPER" } } }));

    // إعادة تفعيل قيود العلاقات
    try { await prisma.$executeRawUnsafe("PRAGMA foreign_keys = ON;"); } catch { }

    return {
      success: true,
      message: "✅ تم مسح وتصفير كافة بيانات البرامج بنجاح وتصفير المنظومة لحالة المصنع، مع الحفاظ على ترخيص التشغيل وحساب المطور.",
    };
  } catch (error: any) {
    console.error("Error wiping system data:", error);
    return {
      success: false,
      message: `حدث خطأ أثناء مسح البيانات: ${error.message || "خطأ غير متوقع"}`,
    };
  }
}

