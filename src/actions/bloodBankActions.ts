"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { checkBloodCompatibility } from "@/lib/bloodCompatibility";
import { getAuthSession } from "@/actions/authActions";
import { logBloodBankActivity } from "@/actions/auditActions";
import { resolveRealEmployeeName } from "@/lib/auditHelpers";

async function getCurrentActorName(fallback?: string): Promise<string> {
  try {
    const s = await getAuthSession();
    return resolveRealEmployeeName(s?.name, fallback, s?.email);
  } catch {}
  return fallback?.trim() || "مستخدم بنك الدم";
}

export interface BloodUnitInput {
  bagNumber: string;
  lineNo?: string;
  lotNumber?: string;
  barcode?: string;
  bloodGroup: string;
  component: string;
  unitsCount?: number;
  volumeMl?: number;
  sourceType?: string;
  supplierName?: string;
  invoiceNumber?: string;
  purchasePrice?: number;
  receivedDate?: string;
  donationDate?: string;
  expiryDate: string;
  storageLocation?: string;
  chemistName?: string;
  notes?: string;
  requiresSerology?: boolean;
  status?: string;
}

export interface IssueBloodInput {
  unitId: number;
  patientName: string;
  medicalRecordNo?: string;
  patientAge?: number;
  patientGender?: string;
  patientBloodGroup?: string;
  hospitalLocation?: string;
  doctorName?: string;
  financialAction: "CASH" | "INSURANCE" | "FREE" | "GOV_HOSPITAL" | "PRIVATE_HOSPITAL" | string;
  price?: number;
  crossMatchResult?: string;
  issuingDate?: string;
  issuedBy?: string;
  receiverName?: string;
  notes?: string;
  caseId?: number;
}

let bloodBankTablesEnsured = false;
export async function ensureBloodBankTables(force = false) {
  if (bloodBankTablesEnsured && !force) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodUnit" (
        "id"              INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "bagNumber"       TEXT NOT NULL UNIQUE,
        "lineNo"          TEXT,
        "lotNumber"       TEXT,
        "barcode"         TEXT NOT NULL UNIQUE,
        "bloodGroup"      TEXT NOT NULL,
        "component"       TEXT NOT NULL,
        "unitsCount"      INTEGER NOT NULL DEFAULT 1,
        "volumeMl"        INTEGER DEFAULT 450,
        "sourceType"      TEXT NOT NULL DEFAULT 'OUTSOURCE',
        "supplierName"    TEXT,
        "invoiceNumber"   TEXT,
        "purchasePrice"   REAL NOT NULL DEFAULT 0.0,
        "receivedDate"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "donationDate"    DATETIME,
        "expiryDate"      DATETIME NOT NULL,
        "status"          TEXT NOT NULL DEFAULT 'AVAILABLE',
        "storageLocation" TEXT DEFAULT 'ثلاجة بنك الدم الرئيسية - رف 1',
        "chemistName"     TEXT,
        "notes"           TEXT,
        "createdAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodIssuance" (
        "id"                INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "issuanceNumber"    TEXT NOT NULL UNIQUE,
        "unitId"            INTEGER NOT NULL UNIQUE,
        "patientName"       TEXT NOT NULL,
        "medicalRecordNo"   TEXT,
        "patientAge"        INTEGER,
        "patientGender"     TEXT,
        "patientBloodGroup" TEXT,
        "hospitalLocation"  TEXT,
        "doctorName"        TEXT,
        "financialAction"   TEXT NOT NULL DEFAULT 'CASH',
        "price"             REAL NOT NULL DEFAULT 0.0,
        "crossMatchResult"  TEXT DEFAULT 'COMPATIBLE',
        "issuingDate"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "issuedBy"          TEXT,
        "receiverName"      TEXT,
        "notes"             TEXT,
        "createdAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodDonor" (
        "id"               INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "donorCode"        TEXT NOT NULL UNIQUE,
        "name"             TEXT NOT NULL,
        "nationalId"       TEXT UNIQUE,
        "phone"            TEXT,
        "gender"           TEXT,
        "age"              INTEGER,
        "bloodGroup"       TEXT,
        "lastDonationDate" DATETIME,
        "donationCount"    INTEGER NOT NULL DEFAULT 0,
        "isEligible"       BOOLEAN NOT NULL DEFAULT 1,
        "medicalNotes"     TEXT,
        "createdAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodSerologyTest" (
        "id"                 INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "bagNumber"          TEXT NOT NULL,
        "barcode"            TEXT NOT NULL,
        "hiv"                TEXT NOT NULL DEFAULT 'NEGATIVE',
        "hcv"                TEXT NOT NULL DEFAULT 'NEGATIVE',
        "hbsAg"              TEXT NOT NULL DEFAULT 'NEGATIVE',
        "syphilis"           TEXT NOT NULL DEFAULT 'NEGATIVE',
        "resultStatus"       TEXT NOT NULL DEFAULT 'PASSED',
        "sampleReceived"     BOOLEAN NOT NULL DEFAULT 1,
        "sampleReceivedAt"   DATETIME,
        "sampleReceivedBy"   TEXT,
        "serologyBloodGroup" TEXT,
        "testedBy"           TEXT,
        "testDate"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "notes"              TEXT,
        "createdAt"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodCrossMatch" (
        "id"                INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "testNumber"        TEXT NOT NULL UNIQUE,
        "unitId"            INTEGER NOT NULL,
        "bagNumber"         TEXT NOT NULL,
        "bloodGroup"        TEXT NOT NULL,
        "patientName"       TEXT NOT NULL,
        "medicalRecordNo"   TEXT,
        "patientAge"        INTEGER,
        "patientGender"     TEXT,
        "patientBloodGroup" TEXT,
        "hospitalLocation"  TEXT,
        "doctorName"        TEXT,
        "crossMatchResult"  TEXT NOT NULL DEFAULT 'COMPATIBLE',
        "testDate"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "testedBy"          TEXT,
        "notes"             TEXT,
        "createdAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodDisposalLog" (
        "id"           INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "bagNumber"    TEXT NOT NULL,
        "lotNumber"    TEXT,
        "component"    TEXT NOT NULL,
        "bloodGroup"   TEXT NOT NULL,
        "donationDate" DATETIME,
        "expiryDate"   DATETIME,
        "department"   TEXT NOT NULL,
        "reason"       TEXT NOT NULL,
        "disposedBy"   TEXT,
        "disposalDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "notes"        TEXT,
        "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodPatientCase" (
        "id"                    INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "caseNumber"            TEXT NOT NULL UNIQUE,
        "patientName"           TEXT NOT NULL,
        "medicalRecordNo"       TEXT,
        "nationalId"            TEXT,
        "phone"                 TEXT,
        "bloodGroup"            TEXT,
        "requestedComponent"    TEXT NOT NULL,
        "requestedUnits"        INTEGER NOT NULL DEFAULT 1,
        "hospitalLocation"      TEXT,
        "doctorName"            TEXT,
        "financialAction"       TEXT NOT NULL DEFAULT 'CASH',
        "priority"              TEXT NOT NULL DEFAULT 'NORMAL',
        "status"                TEXT NOT NULL DEFAULT 'PENDING',
        "assignedBags"          TEXT,
        "isMotherBaby"          BOOLEAN NOT NULL DEFAULT 0,
        "motherName"            TEXT,
        "motherBloodGroup"      TEXT,
        "motherMedicalRecordNo" TEXT,
        "motherCrossMatch"      TEXT,
        "babyCrossMatch"        TEXT,
        "notes"                 TEXT,
        "registeredBy"          TEXT,
        "sampleConfirmed"       BOOLEAN NOT NULL DEFAULT 1,
        "sampleConfirmedBy"     TEXT,
        "sampleConfirmedAt"     DATETIME,
        "createdAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodLabTest" (
        "id"                INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "testNumber"        TEXT NOT NULL UNIQUE,
        "caseId"            INTEGER,
        "patientName"       TEXT NOT NULL,
        "medicalRecordNo"   TEXT,
        "nationalId"        TEXT,
        "patientAge"        INTEGER,
        "patientGender"     TEXT,
        "hospitalLocation"  TEXT,
        "doctorName"        TEXT,
        "hasBloodGroupTest" BOOLEAN NOT NULL DEFAULT 1,
        "bloodGroup"        TEXT,
        "rhFactor"          TEXT,
        "hasCoombsDirect"   BOOLEAN NOT NULL DEFAULT 0,
        "coombsDirect"      TEXT,
        "hasCoombsIndirect" BOOLEAN NOT NULL DEFAULT 0,
        "coombsIndirect"    TEXT,
        "hasViralScreen"    BOOLEAN NOT NULL DEFAULT 0,
        "hcvAb"             TEXT,
        "hbsAg"             TEXT,
        "hivAgAb"           TEXT,
        "syphilisAb"        TEXT,
        "hasAntibodyScreen" BOOLEAN NOT NULL DEFAULT 0,
        "antibodyScreen"    TEXT,
        "antibodyDetails"   TEXT,
        "status"            TEXT NOT NULL DEFAULT 'COMPLETED',
        "testedBy"          TEXT,
        "verifiedBy"        TEXT,
        "notes"             TEXT,
        "testDate"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BloodPlateletDonation" (
        "id"               INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "appointmentCode"  TEXT NOT NULL UNIQUE,
        "donorName"        TEXT NOT NULL,
        "phone"            TEXT,
        "nationalId"       TEXT,
        "bloodGroup"       TEXT NOT NULL,
        "heightCm"         REAL,
        "weightKg"         REAL,
        "hctPercent"       REAL,
        "plateletsCount"   INTEGER,
        "machineName"      TEXT,
        "appointmentDate"  DATETIME NOT NULL,
        "status"           TEXT NOT NULL DEFAULT 'SCHEDULED',
        "unitsCollected"   INTEGER DEFAULT 6,
        "bagNumber"        TEXT,
        "notes"            TEXT,
        "createdAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const caseCols: [string, string][] = [
      ["isMotherBaby", "BOOLEAN NOT NULL DEFAULT 0"],
      ["motherName", "TEXT"],
      ["motherBloodGroup", "TEXT"],
      ["motherMedicalRecordNo", "TEXT"],
      ["motherCrossMatch", "TEXT"],
      ["babyCrossMatch", "TEXT"],
      ["registeredBy", "TEXT"],
      ["sampleConfirmed", "BOOLEAN NOT NULL DEFAULT 1"],
      ["sampleConfirmedBy", "TEXT"],
      ["sampleConfirmedAt", "DATETIME"],
    ];
    for (const [col, def] of caseCols) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE "BloodPatientCase" ADD COLUMN "${col}" ${def}`);
      } catch { }
    }
    const serologyCols: [string, string][] = [
      ["sampleReceived", "BOOLEAN NOT NULL DEFAULT 1"],
      ["sampleReceivedAt", "DATETIME"],
      ["sampleReceivedBy", "TEXT"],
      ["serologyBloodGroup", "TEXT"],
    ];
    for (const [col, def] of serologyCols) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE "BloodSerologyTest" ADD COLUMN "${col}" ${def}`);
      } catch { }
    }
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "BloodLabTest" ADD COLUMN "verifiedBy" TEXT`);
    } catch { }
    // Viral screening + antibody columns for BloodLabTest
    const labTestCols: [string, string][] = [
      ["hasViralScreen", "BOOLEAN NOT NULL DEFAULT 0"],
      ["hcvAb", "TEXT"],
      ["hbsAg", "TEXT"],
      ["hivAgAb", "TEXT"],
      ["syphilisAb", "TEXT"],
      ["hasAntibodyScreen", "BOOLEAN NOT NULL DEFAULT 0"],
      ["antibodyScreen", "TEXT"],
      ["antibodyDetails", "TEXT"],
    ];
    for (const [col, def] of labTestCols) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE "BloodLabTest" ADD COLUMN "${col}" ${def}`);
      } catch { }
    }
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "BloodUnit" ADD COLUMN "purchasePrice" REAL NOT NULL DEFAULT 0`);
    } catch { }
    bloodBankTablesEnsured = true;
  } catch (e) {
    console.warn("ensureBloodBankTables warning:", e);
  }
}

// 1. لوحة الإحصائيات الشاملة لبنك الدم
export async function getBloodBankDashboardMetrics(existingUnits?: any[]) {
  try {
    const now = new Date();
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(now.getDate() + 7);

    // حساب لحظي في الذاكرة (0ms) لمنع أي استعلامات بطيئة أو ضغط على قاعدة البيانات
    let allUnits = existingUnits;
    if (!allUnits) {
      allUnits = await prisma.bloodUnit.findMany({
        select: {
          id: true,
          status: true,
          bloodGroup: true,
          component: true,
          expiryDate: true,
        },
      });
    }

    const groupStock: Record<string, number> = {
      "A+": 0, "A-": 0, "B+": 0, "B-": 0,
      "AB+": 0, "AB-": 0, "O+": 0, "O-": 0,
    };
    const componentStock: Record<string, number> = {};

    let totalAvailable = 0;
    let totalReserved = 0;
    let totalIssued = 0;
    let nearExpiryCount = 0;
    let expiredCount = 0;

    for (const u of allUnits) {
      if (u.status === "AVAILABLE" || u.status === "RESERVED" || u.status === "COMPATIBLE") {
        const exp = u.expiryDate ? new Date(u.expiryDate) : null;
        const isExpired = exp ? exp < now : false;

        // فقط الأكياس الصالحة للاستخدام (غير المنتهية) تحسب في الرصيد الحي والمصفوفة
        if (!isExpired) {
          totalAvailable++;
          if (u.status === "RESERVED" || u.status === "COMPATIBLE") {
            totalReserved++;
          }
          const bg = (u.bloodGroup || "").replace("neg", "-");
          if (groupStock[bg] !== undefined) {
            groupStock[bg]++;
          }
          if (u.component) {
            componentStock[u.component] = (componentStock[u.component] || 0) + 1;
          }
        }

        if (exp) {
          const compLower = (u.component || "").toLowerCase();

          // قواعد التنبيه الذكية حسب مواصفات بنك الدم:
          // أكياس الدم (RBCs / Whole Blood): تنبيه قبل 7 أيام
          // أكياس البلازما (FFP, FP, CSP, Cryo): تنبيه قبل 120 يوماً
          // الصفائح الدموية (Platelets / PLT): تنبيه قبل يوم واحد (24-48 ساعة)
          let warningDays = 7;
          if (
            compLower.includes("plasma") ||
            compLower.includes("ffp") ||
            compLower.includes("fp") ||
            compLower.includes("cryo") ||
            compLower.includes("csp") ||
            compLower.includes("بلازما") ||
            compLower.includes("كرايو")
          ) {
            warningDays = 120;
          } else if (compLower.includes("platelet") || compLower.includes("صفائح") || compLower.includes("plt")) {
            warningDays = 1;
          }

          const warningThreshold = new Date(now.getTime() + warningDays * 24 * 60 * 60 * 1000);

          if (exp < now) {
            expiredCount++;
            nearExpiryCount++; // تحسب في إجمالي تنبيهات الصلاحية
          } else if (exp <= warningThreshold) {
            nearExpiryCount++;
          }
        }
      } else if (u.status === "ISSUED") {
        totalIssued++;
      }
    }

    return {
      success: true,
      data: {
        totalAvailable,
        totalReserved,
        totalIssued,
        nearExpiryCount,
        expiredCount,
        groupStock,
        componentStock,
        recentIssuances: [],
      },
    };
  } catch (error: any) {
    console.error("Error fetching blood bank metrics:", error);
    return { success: false, error: "تعذر تحميل إحصائيات بنك الدم" };
  }
}

// 2. جلب أكياس الدم مع الفلاتر والبحث
export async function getBloodUnits(filters?: {
  bloodGroup?: string;
  component?: string;
  status?: string;
  search?: string;
  nearExpiryOnly?: boolean;
}) {
  try {
    await ensureBloodBankTables();
    const where: any = {};

    if (filters?.bloodGroup) {
      where.bloodGroup = filters.bloodGroup;
    }
    if (filters?.component) {
      where.component = filters.component;
    }
    if (filters?.status && filters.status !== "ALL") {
      where.status = filters.status;
    }

    if (filters?.nearExpiryOnly) {
      const now = new Date();
      const in120Days = new Date(now.getTime() + 120 * 24 * 60 * 60 * 1000);
      where.expiryDate = { lte: in120Days };
    }

    if (filters?.search) {
      const q = filters.search.trim();
      where.OR = [
        { bagNumber: { contains: q } },
        { barcode: { contains: q } },
        { lineNo: { contains: q } },
        { supplierName: { contains: q } },
      ];
    }

    let units = await prisma.bloodUnit.findMany({
      where,
      orderBy: { expiryDate: "asc" },
      include: { issuanceRecord: true },
    });

    if (filters?.nearExpiryOnly) {
      const now = new Date();
      units = units.filter((u: any) => {
        if (!u.expiryDate) return false;
        const exp = new Date(u.expiryDate);
        const compLower = (u.component || "").toLowerCase();
        let warningDays = 7;
        if (
          compLower.includes("plasma") ||
          compLower.includes("ffp") ||
          compLower.includes("fp") ||
          compLower.includes("cryo") ||
          compLower.includes("csp") ||
          compLower.includes("بلازما") ||
          compLower.includes("كرايو")
        ) {
          warningDays = 120;
        } else if (compLower.includes("platelet") || compLower.includes("صفائح") || compLower.includes("plt")) {
          warningDays = 1;
        }
        const threshold = new Date(now.getTime() + warningDays * 24 * 60 * 60 * 1000);
        return exp <= threshold && exp >= now;
      });
    }

    return { success: true, data: units };
  } catch (error: any) {
    console.error("Error fetching blood units:", error);
    return { success: false, error: "فشل تحميل سجل أكياس الدم" };
  }
}

// 3. إضافة كيس دم جديد (توريد خارجي أو تبرع)
export async function createBloodUnit(data: BloodUnitInput) {
  try {
    await ensureBloodBankTables();
    const bag =
      data.bagNumber?.trim() ||
      (await getNextSequentialBagNumber({
        sourceType: data.sourceType,
        component: data.component,
      }));
    const bg = data.bloodGroup?.trim() || "O+";
    const barcode = data.barcode?.trim() || `*H${bag}${bg}*`;

    // تحقق من عدم التكرار
    const existing = await prisma.bloodUnit.findFirst({
      where: {
        OR: [{ bagNumber: bag }, { barcode: barcode }],
      },
    });

    if (existing) {
      return { success: false, error: `كيس الدم برقم ${bag} أو باركود ${barcode} مسجل بالفعل مسبقاً.` };
    }

    let finalNotes = data.notes?.trim() || "";
    if (data.sourceType === "OUTSOURCE" && data.requiresSerology) {
      if (!finalNotes.includes("[REQUIRES_SEROLOGY]")) {
        finalNotes = (finalNotes + " [REQUIRES_SEROLOGY]").trim();
      }
    }

    const purchasePriceVal = Math.max(0, Number(data.purchasePrice || 0) || 0);
    const actorName = await getCurrentActorName(data.chemistName);
    const newUnit = await prisma.bloodUnit.create({
      data: {
        bagNumber: bag,
        lineNo: data.lineNo?.trim() || null,
        lotNumber: data.lotNumber?.trim() || null,
        barcode: barcode,
        bloodGroup: bg,
        component: data.component,
        unitsCount: data.unitsCount || 1,
        volumeMl: data.volumeMl || 450,
        sourceType: data.sourceType || "OUTSOURCE",
        supplierName: data.supplierName?.trim() || "توريد خارجي",
        invoiceNumber: data.invoiceNumber?.trim() || null,
        purchasePrice: purchasePriceVal,
        receivedDate: data.receivedDate ? new Date(data.receivedDate) : new Date(),
        donationDate: data.donationDate ? new Date(data.donationDate) : null,
        expiryDate: new Date(data.expiryDate),
        // الأكياس الواردة من الخارج الجاهزة تدخل المخزن مباشرة كـ AVAILABLE
        // وتدخل الحجر الصحي (QUARANTINED) فقط إذا اختار المستخدم إجراء فحص سيرولوجي (requiresSerology)
        status: data.requiresSerology ? "QUARANTINED" : "AVAILABLE",
        storageLocation: data.storageLocation?.trim() || "ثلاجة بنك الدم الرئيسية",
        chemistName: actorName,
        notes: finalNotes || null,
      },
    });

    await logBloodBankActivity({
      module: "أرصدة الدم",
      action: `توريد / تسجيل كيس دم (${bg})`,
      details: `رقم الكيس: #${bag} | المشتق: ${data.component} | المورد: ${newUnit.supplierName || "—"}${purchasePriceVal > 0 ? ` | تكلفة الشراء: ${purchasePriceVal} ج.م` : ""} | الحالة: ${newUnit.status}`,
      status: newUnit.status === "AVAILABLE" ? "success" : "info",
      dedupeId: `bb-unit-${newUnit.id}`,
    });

    revalidatePath("/blood-bank");
    return { success: true, data: newUnit };
  } catch (error: any) {
    console.error("Error creating blood unit:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء إضافة كيس الدم" };
  }
}

// 3.5 تفعيل أو إلغاء إدراج كيس خارجي في قسم الفحوصات والسيرولوجي (اختياري)
export async function toggleUnitSerology(unitId: number, enable: boolean) {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id: unitId } });
    if (!unit) return { success: false, error: "كيس الدم غير موجود" };

    let currentNotes = unit.notes || "";
    if (enable) {
      if (!currentNotes.includes("[REQUIRES_SEROLOGY]")) {
        currentNotes = (currentNotes + " [REQUIRES_SEROLOGY]").trim();
      }
    } else {
      currentNotes = currentNotes.replace("[REQUIRES_SEROLOGY]", "").trim();
    }

    const updated = await prisma.bloodUnit.update({
      where: { id: unitId },
      data: { notes: currentNotes || null },
    });

    await logBloodBankActivity({
      module: "السيرولوجي",
      action: enable ? `إدراج كيس خارجي في السيرولوجي` : `استبعاد كيس خارجي من السيرولوجي`,
      details: `الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component})`,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return { success: true, data: updated };
  } catch (err: any) {
    console.error("Error toggling unit serology:", err);
    return { success: false, error: err.message || "حدث خطأ أثناء تعديل حالة الفحص" };
  }
}

// 4. تعديل بيانات كيس الدم
export async function updateBloodUnit(id: number, data: Partial<BloodUnitInput>) {
  try {
    await ensureBloodBankTables();
    const updated = await prisma.bloodUnit.update({
      where: { id },
      data: {
        ...(data.bagNumber && { bagNumber: data.bagNumber.trim() }),
        ...(data.bloodGroup && { bloodGroup: data.bloodGroup }),
        ...(data.component && { component: data.component }),
        ...(data.lineNo !== undefined && { lineNo: data.lineNo?.trim() || null }),
        ...(data.lotNumber !== undefined && { lotNumber: data.lotNumber?.trim() || null }),
        ...(data.volumeMl !== undefined && { volumeMl: Number(data.volumeMl) }),
        ...(data.supplierName !== undefined && { supplierName: data.supplierName?.trim() || null }),
        ...(data.purchasePrice !== undefined && { purchasePrice: Math.max(0, Number(data.purchasePrice) || 0) }),
        ...(data.chemistName !== undefined && { chemistName: data.chemistName?.trim() || null }),
        ...(data.storageLocation !== undefined && { storageLocation: data.storageLocation?.trim() || null }),
        ...(data.donationDate && { donationDate: new Date(data.donationDate) }),
        ...(data.receivedDate && { receivedDate: new Date(data.receivedDate) }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.status && { status: data.status }),
        ...(data.expiryDate && { expiryDate: new Date(data.expiryDate) }),
      },
    });

    await logBloodBankActivity({
      module: data.status === "AVAILABLE" ? "إفراج تشغيلة" : "أرصدة الدم",
      action: data.status === "AVAILABLE" ? `إفراج طبي وتعديل حالة كيس (#${updated.bagNumber})` : `تعديل بيانات كيس (#${updated.bagNumber})`,
      details: `الكيس #${updated.bagNumber} (${updated.bloodGroup} - ${updated.component}) | الحالة: ${updated.status}`,
      status: data.status === "AVAILABLE" ? "success" : "info",
    });

    revalidatePath("/blood-bank");
    return { success: true, data: updated, message: "تم تحديث بيانات كيس الدم بنجاح" };
  } catch (error: any) {
    console.error("Error updating blood unit:", error);
    return { success: false, error: error.message || "تعذر تحديث بيانات الكيس" };
  }
}

// 5. حذف كيس دم (إذا لم يكن منصرفاً)
export async function deleteBloodUnit(id: number) {
  try {
    const unit = await prisma.bloodUnit.findUnique({
      where: { id },
      include: { issuanceRecord: true },
    });

    if (!unit) {
      return { success: false, error: "الكيس غير موجود" };
    }

    if (unit.status === "ISSUED" || unit.issuanceRecord) {
      return { success: false, error: "لا يمكن حذف كيس دم تم صرفه بالفعل لمريض. يمكنك فقط مراجعة سجل الصرف." };
    }

    await prisma.bloodUnit.delete({ where: { id } });

    await logBloodBankActivity({
      module: "أرصدة الدم",
      action: `حذف كيس دم (#${unit.bagNumber})`,
      details: `تم حذف الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component}) نهائياً`,
      status: "warning",
    });

    revalidatePath("/blood-bank");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting blood unit:", error);
    return { success: false, error: "تعذر حذف كيس الدم" };
  }
}

// 5b. إتلاف وإسقاط طبي لكيس دم (Discard / Quarantine)
export async function discardBloodUnit(id: number, reason: string, chemistName?: string) {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id } });
    if (!unit) return { success: false, error: "كيس الدم غير موجود" };
    if (unit.status === "ISSUED") return { success: false, error: "لا يمكن إتلاف كيس تم صرفه لمريض" };

    const actorName = await getCurrentActorName(chemistName);
    const discardNote = `[إتلاف طبي - ${new Date().toLocaleDateString("ar-EG")}] السبب: ${reason} (بواسطة: ${actorName})`;
    const updated = await prisma.bloodUnit.update({
      where: { id },
      data: {
        status: "DISCARDED",
        notes: unit.notes ? `${unit.notes} | ${discardNote}` : discardNote,
      },
    });

    await logBloodBankActivity({
      module: "الإتلاف والأمان الطبي",
      action: `إتلاف وإسقاط كيس دم (#${unit.bagNumber})`,
      details: `إتلاف الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component}) | السبب: ${reason}`,
      actorFallback: actorName,
      status: "warning",
    });

    revalidatePath("/blood-bank");
    return { success: true, data: updated };
  } catch (error: any) {
    console.error("Error discarding blood unit:", error);
    return { success: false, error: "تعذر تنفيذ الإتلاف الطبي لكيس الدم" };
  }
}

// 6. صرف كيس دم لمريض / مستشفى (Issuing)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// دوال توليد أكواد فريدة ومضمونة عدم التكرار (Collision-Proof Sequence Generators)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function generateUniqueCrossMatchNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const lastRecord = await prisma.bloodCrossMatch.findFirst({
    where: { testNumber: { startsWith: `XM-${year}-` } },
    orderBy: { id: "desc" },
  });

  let nextSeq = 1;
  if (lastRecord && lastRecord.testNumber) {
    const match = lastRecord.testNumber.match(/XM-\d{4}-(\d+)/);
    if (match && match[1]) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed)) {
        nextSeq = parsed + 1;
      }
    }
  }

  let candidate = `XM-${year}-${String(nextSeq).padStart(4, "0")}`;
  while (await prisma.bloodCrossMatch.findUnique({ where: { testNumber: candidate } })) {
    nextSeq++;
    candidate = `XM-${year}-${String(nextSeq).padStart(4, "0")}`;
  }

  return candidate;
}

export async function generateUniqueIssuanceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const lastRecord = await prisma.bloodIssuance.findFirst({
    where: { issuanceNumber: { startsWith: `ISS-${year}-` } },
    orderBy: { id: "desc" },
  });

  let nextSeq = 1;
  if (lastRecord && lastRecord.issuanceNumber) {
    const match = lastRecord.issuanceNumber.match(/ISS-\d{4}-(\d+)/);
    if (match && match[1]) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed)) {
        nextSeq = parsed + 1;
      }
    }
  }

  let candidate = `ISS-${year}-${String(nextSeq).padStart(4, "0")}`;
  while (await prisma.bloodIssuance.findUnique({ where: { issuanceNumber: candidate } })) {
    nextSeq++;
    candidate = `ISS-${year}-${String(nextSeq).padStart(4, "0")}`;
  }

  return candidate;
}

export async function generateUniqueCaseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const lastRecord = await prisma.bloodPatientCase.findFirst({
    where: { caseNumber: { startsWith: `REQ-${year}-` } },
    orderBy: { id: "desc" },
  });

  const START_SEQ = 10372;
  let nextSeq = START_SEQ;
  if (lastRecord && lastRecord.caseNumber) {
    const match = lastRecord.caseNumber.match(/REQ-\d{4}-(\d+)/);
    if (match && match[1]) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed)) {
        nextSeq = Math.max(START_SEQ, parsed + 1);
      }
    }
  }

  let candidate = `REQ-${year}-${String(nextSeq).padStart(4, "0")}`;
  while (await prisma.bloodPatientCase.findUnique({ where: { caseNumber: candidate } })) {
    nextSeq++;
    candidate = `REQ-${year}-${String(nextSeq).padStart(4, "0")}`;
  }

  return candidate;
}

export async function generateUniqueMedicalRecordNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const lastRecord = await prisma.bloodPatientCase.findFirst({
    where: { medicalRecordNo: { startsWith: `MRN-${year}-` } },
    orderBy: { id: "desc" },
  });

  const START_SEQ = 10372;
  let nextSeq = START_SEQ;
  if (lastRecord && lastRecord.medicalRecordNo) {
    const match = lastRecord.medicalRecordNo.match(/MRN-\d{4}-(\d+)/);
    if (match && match[1]) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed)) {
        nextSeq = Math.max(START_SEQ, parsed + 1);
      }
    }
  }

  let candidate = `MRN-${year}-${String(nextSeq).padStart(4, "0")}`;
  while (await prisma.bloodPatientCase.findFirst({ where: { medicalRecordNo: candidate } })) {
    nextSeq++;
    candidate = `MRN-${year}-${String(nextSeq).padStart(4, "0")}`;
  }

  return candidate;
}

export async function issueBloodUnit(data: IssueBloodInput): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
  isIncompatible?: boolean;
}> {
  try {
    await ensureBloodBankTables();

    // إذا كانت النتيجة غير متوافق: طبياً يُمنع منعاً باتاً صرف الكيس للمريض
    // ويتم فقط تسجيل فحص التطابق مع إبقاء الكيس متاحاً بالثلاجات لمريض آخر
    if (data.crossMatchResult === "INCOMPATIBLE") {
      return await saveCrossMatchTest({
        unitId: data.unitId,
        patientName: data.patientName,
        medicalRecordNo: data.medicalRecordNo,
        patientAge: data.patientAge,
        patientGender: data.patientGender,
        patientBloodGroup: data.patientBloodGroup,
        hospitalLocation: data.hospitalLocation,
        doctorName: data.doctorName,
        crossMatchResult: "INCOMPATIBLE",
        notes: data.notes,
        testedBy: data.issuedBy,
      });
    }

    const unit = await prisma.bloodUnit.findUnique({
      where: { id: data.unitId },
    });

    if (!unit) {
      return { success: false, error: "كيس الدم غير موجود في النظام" };
    }

    if (unit.status !== "AVAILABLE" && unit.status !== "RESERVED" && unit.status !== "COMPATIBLE") {
      return { success: false, error: `كيس الدم غير متاح للصرف حالياً (الحالة: ${unit.status})` };
    }

    if (unit.expiryDate && new Date(unit.expiryDate) < new Date()) {
      return { success: false, error: "⛔ تم حظر الصرف: كيس الدم منتهي الصلاحية طبياً وممنوع نقله لأي مريض. يرجى تكهينه وإعدامه." };
    }

    // ══════════════════════════════════════════════════════════════════════════
    // 🛡️ فحص الأمان الطبي والتوافق الصارم لفصائل الدم (Transfusion Safety Guard)
    // ══════════════════════════════════════════════════════════════════════════
    const cleanPatientName = (data.patientName || "").trim();
    const cleanMrn = (data.medicalRecordNo || "").trim();

    // البحث عن أي سجلات سابقة لنفس المريض (في الحالات، أو الصرف السابق، أو التحاليل)
    const patientCaseOrConditions: any[] = [];
    if (cleanMrn) {
      patientCaseOrConditions.push({ medicalRecordNo: cleanMrn });
      patientCaseOrConditions.push({ nationalId: cleanMrn });
    }
    if (cleanPatientName && cleanPatientName.length > 2 && !cleanPatientName.includes("مستشفى")) {
      patientCaseOrConditions.push({ patientName: cleanPatientName });
    }

    const issuanceOrConditions: any[] = [];
    if (cleanMrn) {
      issuanceOrConditions.push({ medicalRecordNo: cleanMrn });
    }
    if (cleanPatientName && cleanPatientName.length > 2 && !cleanPatientName.includes("مستشفى")) {
      issuanceOrConditions.push({ patientName: cleanPatientName });
    }

    let existingPatientGroup: string | null = null;
    try {
      if (patientCaseOrConditions.length > 0) {
        const prevCase = await prisma.bloodPatientCase.findFirst({
          where: { OR: patientCaseOrConditions, bloodGroup: { not: "PENDING" } },
          select: { bloodGroup: true },
          orderBy: { id: "desc" },
        });
        const prevLab = await prisma.bloodLabTest.findFirst({
          where: { OR: patientCaseOrConditions, bloodGroup: { not: null } },
          select: { bloodGroup: true },
          orderBy: { id: "desc" },
        });
        const prevIssuance = issuanceOrConditions.length > 0
          ? await prisma.bloodIssuance.findFirst({
            where: { OR: issuanceOrConditions, patientBloodGroup: { not: null } },
            select: { patientBloodGroup: true },
            orderBy: { id: "desc" },
          })
          : null;

        existingPatientGroup = prevCase?.bloodGroup || prevIssuance?.patientBloodGroup || prevLab?.bloodGroup || null;
      }
    } catch (lookupErr) {
      console.warn("Transfusion safety historical lookup notice (safe fallback):", lookupErr);
    }

    const effectivePatientGroup = existingPatientGroup || data.patientBloodGroup?.trim();

    if (effectivePatientGroup && unit.bloodGroup) {
      // إذا كان المريض مسجلاً مسبقاً بفصيلة وحاول المستخدم صرف فصيلة متعارضة
      if (existingPatientGroup && data.patientBloodGroup && data.patientBloodGroup !== existingPatientGroup) {
        return {
          success: false,
          error: `🚫 خطأ جسيم في هوية المريض: المريض (${cleanPatientName}) مثبت في السجلات الطبية السابقة بفصيلة (${existingPatientGroup})، ولا يمكن تسجيل صرف دم له بفصيلة أخرى (${data.patientBloodGroup}) لمنع حدوث خلط عينات أو تحلل دموي خطير.`
        };
      }

      // فحص التوافق الطبي لكيس الدم مع فصيلة المريض بحسب نوع المكون (RBC vs Plasma vs Cryo vs Platelets)
      const compatibility = checkBloodCompatibility(unit.bloodGroup, effectivePatientGroup, unit.component || "");
      if (compatibility === "BLOCKED") {
        return {
          success: false,
          error: `🚫 منع صرف طبي إلزامي: المريض (${cleanPatientName}) فصيلته الطبية (${effectivePatientGroup}) بينما كيس الدم فصيلته (${unit.bloodGroup}). هذا النقل غير متوافق طبياً نهائياً ويؤدي إلى مضاعفات نقل دم قاتلة، لذلك تم حظر الصرف.`
        };
      }
    }

    const issNum = await generateUniqueIssuanceNumber();
    const realIssuer = await getCurrentActorName(data.issuedBy);

    // تنفيذ عملية الصرف في معاملة واحدة باستخدام upsert لتجنب أي تعارض في unitId فريد
    const [issuance] = await prisma.$transaction([
      prisma.bloodIssuance.upsert({
        where: { unitId: data.unitId },
        update: {
          patientName: data.patientName.trim(),
          medicalRecordNo: data.medicalRecordNo?.trim() || null,
          patientAge: data.patientAge || null,
          patientGender: data.patientGender || null,
          patientBloodGroup: effectivePatientGroup || data.patientBloodGroup || null,
          hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
          doctorName: data.doctorName?.trim() || null,
          financialAction: data.financialAction || "CASH",
          price: data.price || 0,
          crossMatchResult: data.crossMatchResult || "COMPATIBLE",
          issuingDate: data.issuingDate ? new Date(data.issuingDate) : new Date(),
          issuedBy: realIssuer,
          receiverName: data.receiverName?.trim() || null,
          notes: data.notes?.trim() || null,
        },
        create: {
          issuanceNumber: issNum,
          unitId: data.unitId,
          patientName: data.patientName.trim(),
          medicalRecordNo: data.medicalRecordNo?.trim() || null,
          patientAge: data.patientAge || null,
          patientGender: data.patientGender || null,
          patientBloodGroup: effectivePatientGroup || data.patientBloodGroup || null,
          hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
          doctorName: data.doctorName?.trim() || null,
          financialAction: data.financialAction || "CASH",
          price: data.price || 0,
          crossMatchResult: data.crossMatchResult || "COMPATIBLE",
          issuingDate: data.issuingDate ? new Date(data.issuingDate) : new Date(),
          issuedBy: realIssuer,
          receiverName: data.receiverName?.trim() || null,
          notes: data.notes?.trim() || null,
        },
      }),
      prisma.bloodUnit.update({
        where: { id: data.unitId },
        data: { status: "ISSUED" },
      }),
    ]);

    // تحديث طلب الحالة للمريض إذا كان مرتبطاً بهذا الكيس (دعم الصرف الجزئي للطلبات متعددة المشتقات/الكميات)
    try {
      await syncPatientCaseDispenseProgress({
        caseId: data.caseId,
        bagNumber: unit.bagNumber,
      });
    } catch (e) {
      console.warn("PatientCase status completion update notice:", e);
    }

    // توثيق الفحص أيضاً في سجل التوافق العام
    try {
      const existingXm = await prisma.bloodCrossMatch.findFirst({
        where: { unitId: data.unitId, patientName: data.patientName.trim() },
      });
      if (!existingXm) {
        const testNum = await generateUniqueCrossMatchNumber();
        await prisma.bloodCrossMatch.create({
          data: {
            testNumber: testNum,
            unitId: data.unitId,
            bagNumber: unit.bagNumber,
            bloodGroup: unit.bloodGroup,
            patientName: data.patientName.trim(),
            medicalRecordNo: data.medicalRecordNo?.trim() || null,
            patientAge: data.patientAge || null,
            patientGender: data.patientGender || null,
            patientBloodGroup: data.patientBloodGroup || null,
            hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
            doctorName: data.doctorName?.trim() || null,
            crossMatchResult: data.crossMatchResult || "COMPATIBLE",
            testedBy: realIssuer,
            notes: data.notes?.trim() || null,
          },
        });
      }
    } catch (e) {
      console.warn("CrossMatch log notice:", e);
    }

    await logBloodBankActivity({
      module: "صرف الدم",
      action: `صرف كيس دم (#${unit.bagNumber})`,
      details: `صرف الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component}) للمريض/الجهة "${data.patientName.trim()}" | كود الإيصال: ${issuance.issuanceNumber} (${data.financialAction})`,
      actorFallback: realIssuer,
      status: "success",
      dedupeId: `bb-iss-${issuance.id}`,
    });

    revalidatePath("/blood-bank");
    return { success: true, data: issuance };
  } catch (error: any) {
    console.error("Error issuing blood unit:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء صرف كيس الدم" };
  }
}

// 6.5 توثيق اختبارات التوافق والمطابقة المجهرية (Cross-Match Tests)
export async function saveCrossMatchTest(data: {
  unitId: number;
  patientName: string;
  medicalRecordNo?: string;
  patientAge?: number;
  patientGender?: string;
  patientBloodGroup?: string;
  hospitalLocation?: string;
  doctorName?: string;
  crossMatchResult: string;
  notes?: string;
  testedBy?: string;
}): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
  isIncompatible?: boolean;
}> {
  try {
    const unit = await prisma.bloodUnit.findUnique({
      where: { id: data.unitId },
    });

    if (!unit) {
      return { success: false, error: "كيس الدم غير موجود في النظام" };
    }

    const testNum = await generateUniqueCrossMatchNumber();
    const realTester = await getCurrentActorName(data.testedBy);

    const crossMatch = await prisma.bloodCrossMatch.create({
      data: {
        testNumber: testNum,
        unitId: data.unitId,
        bagNumber: unit.bagNumber,
        bloodGroup: unit.bloodGroup,
        patientName: data.patientName.trim(),
        medicalRecordNo: data.medicalRecordNo?.trim() || null,
        patientAge: data.patientAge || null,
        patientGender: data.patientGender || null,
        patientBloodGroup: data.patientBloodGroup || null,
        hospitalLocation: data.hospitalLocation?.trim() || "قسم العمليات / الرعاية",
        doctorName: data.doctorName?.trim() || null,
        crossMatchResult: data.crossMatchResult || "COMPATIBLE",
        testedBy: realTester,
        notes: data.notes?.trim() || null,
      },
    });

    // حالة عدم التوافق (INCOMPATIBLE):
    // يمنع صرف الكيس منعاً باتاً، ويظل الكيس متاحاً بالثلاجات لمريض آخر متوافق
    // ولا يتم إدراجه في صفحة الصرف أو مبيعات الدم
    if (data.crossMatchResult === "INCOMPATIBLE") {
      await logBloodBankActivity({
        module: "التوافق",
        action: `فحص توافق غير متوافق (#${unit.bagNumber})`,
        details: `كيس #${unit.bagNumber} (${unit.bloodGroup}) غير متوافق مع المريض "${data.patientName.trim()}" (${testNum})`,
        actorFallback: realTester,
        status: "warning",
        dedupeId: `bb-xm-${crossMatch.id}`,
      });
      revalidatePath("/blood-bank");
      return {
        success: true,
        data: crossMatch,
        isIncompatible: true,
        message: `تم توثيق فحص التطابق بنجاح (النتيجة: غير متوافق ❌). الكيس (#${unit.bagNumber}) ظل متاحاً بالثلاجة لمريض آخر ولم يتم صرفه.`,
      };
    }

    // في حال التوافق الكامل (COMPATIBLE): يتم إتمام عملية الصرف إذا كان الكيس متاحاً أو محجوزاً
    if (unit.status === "AVAILABLE" || unit.status === "RESERVED" || unit.status === "COMPATIBLE") {
      const issNum = await generateUniqueIssuanceNumber();
      await prisma.$transaction([
        prisma.bloodIssuance.upsert({
          where: { unitId: data.unitId },
          update: {
            patientName: data.patientName.trim(),
            medicalRecordNo: data.medicalRecordNo?.trim() || null,
            patientAge: data.patientAge || null,
            patientGender: data.patientGender || null,
            patientBloodGroup: data.patientBloodGroup || null,
            hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
            doctorName: data.doctorName?.trim() || null,
            financialAction: "GOV_HOSPITAL",
            price: 0,
            crossMatchResult: data.crossMatchResult,
            issuedBy: realTester,
            receiverName: data.patientName.trim(),
            notes: data.notes?.trim() || null,
          },
          create: {
            issuanceNumber: issNum,
            unitId: data.unitId,
            patientName: data.patientName.trim(),
            medicalRecordNo: data.medicalRecordNo?.trim() || null,
            patientAge: data.patientAge || null,
            patientGender: data.patientGender || null,
            patientBloodGroup: data.patientBloodGroup || null,
            hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
            doctorName: data.doctorName?.trim() || null,
            financialAction: "GOV_HOSPITAL",
            price: 0,
            crossMatchResult: data.crossMatchResult,
            issuedBy: realTester,
            receiverName: data.patientName.trim(),
            notes: data.notes?.trim() || null,
          },
        }),
        prisma.bloodUnit.update({
          where: { id: data.unitId },
          data: { status: "ISSUED" },
        }),
      ]);
    }

    await logBloodBankActivity({
      module: "التوافق",
      action: `توثيق فحص توافق متوافق (#${unit.bagNumber})`,
      details: `توافق كيس #${unit.bagNumber} (${unit.bloodGroup}) للمريض "${data.patientName.trim()}" (${testNum})`,
      actorFallback: realTester,
      status: "success",
      dedupeId: `bb-xm-${crossMatch.id}`,
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: crossMatch,
      isIncompatible: false,
      message: `تم توثيق اختبار التوافق والمطابقة بنجاح (النتيجة: متوافق تماماً ✓) وصرف الكيس للمريض.`,
    };
  } catch (error: any) {
    console.error("Error saving cross match test:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء تسجيل فحص التوافق" };
  }
}

// 6.6 جلب سجل اختبارات التوافق والمطابقة المجهرية
export async function getCrossMatchTests(search?: string) {
  try {
    const where: any = {};
    if (search) {
      const q = search.trim();
      where.OR = [
        { patientName: { contains: q } },
        { testNumber: { contains: q } },
        { bagNumber: { contains: q } },
        { medicalRecordNo: { contains: q } },
      ];
    }

    const tests = await prisma.bloodCrossMatch.findMany({
      where,
      orderBy: { testDate: "desc" },
    });

    return { success: true, data: tests };
  } catch (error: any) {
    console.error("Error fetching cross match tests:", error);
    return { success: false, error: "تعذر تحميل سجل فحوصات التوافق" };
  }
}

// 6.7 تعديل وتبديل نتيجة فحص التوافق (Toggle Result: COMPATIBLE <-> INCOMPATIBLE)
export async function toggleCrossMatchResult(data: {
  id: number;
  type: "CROSS_MATCH" | "ISSUANCE";
  newResult: "COMPATIBLE" | "INCOMPATIBLE";
  reason?: string;
  updatedBy?: string;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const isNewIncompatible = data.newResult === "INCOMPATIBLE";
    const realActor = await getCurrentActorName(data.updatedBy);
    const auditNote = `[${new Date().toLocaleString("ar-EG")}] تم تعديل نتيجة التوافق إلى (${data.newResult === "COMPATIBLE" ? "متوافق" : "غير متوافق"}) بواسطة: ${realActor}${data.reason ? ` - السبب: ${data.reason}` : ""}`;

    if (data.type === "CROSS_MATCH") {
      const xm = await prisma.bloodCrossMatch.findUnique({
        where: { id: data.id },
      });
      if (!xm) {
        return { success: false, error: "سجل فحص التوافق غير موجود" };
      }

      await prisma.bloodCrossMatch.update({
        where: { id: data.id },
        data: {
          crossMatchResult: data.newResult,
          notes: xm.notes ? `${xm.notes}\n${auditNote}` : auditNote,
        },
      });

      // إذا تحول إلى غير متوافق: نقوم بتحرير الكيس المحجوز إن كان محجوزاً لهذا المريض
      if (isNewIncompatible) {
        const unit = await prisma.bloodUnit.findUnique({
          where: { id: xm.unitId },
        });

        if (unit && unit.status === "RESERVED") {
          await prisma.bloodUnit.update({
            where: { id: unit.id },
            data: {
              status: "AVAILABLE",
              notes: `الكيس متاح بالرصيد (تم استبعاده لعدم التطابق المناعي مع المريض: ${xm.patientName})`,
            },
          });
        }

        // تحديث أي حالة مريض مسجل بها هذا الكيس
        await prisma.bloodPatientCase.updateMany({
          where: { assignedBags: xm.bagNumber },
          data: {
            assignedBags: null,
          },
        });
      } else {
        // إذا تحول إلى متوافق: تحديث ملاحظات الكيس
        const unit = await prisma.bloodUnit.findUnique({
          where: { id: xm.unitId },
        });
        if (unit && (unit.status === "AVAILABLE" || unit.status === "RESERVED")) {
          await prisma.bloodUnit.update({
            where: { id: unit.id },
            data: {
              status: "RESERVED",
              notes: `متوافق ومحجوز نهائياً للحالة: ${xm.patientName} (${xm.testNumber})`,
            },
          });
        }
      }

      // مزامنة سجل الصرف إن وجد
      try {
        await prisma.bloodIssuance.updateMany({
          where: { unitId: xm.unitId, patientName: xm.patientName },
          data: {
            crossMatchResult: data.newResult,
          },
        });
      } catch (e) {
        console.warn("Issuance sync notice:", e);
      }
    } else if (data.type === "ISSUANCE") {
      const iss = await prisma.bloodIssuance.findUnique({
        where: { id: data.id },
      });
      if (!iss) {
        return { success: false, error: "سجل الصرف غير موجود" };
      }

      await prisma.bloodIssuance.update({
        where: { id: data.id },
        data: {
          crossMatchResult: data.newResult,
          notes: iss.notes ? `${iss.notes}\n${auditNote}` : auditNote,
        },
      });

      // مزامنة فحص التوافق المناظر إن وجد
      try {
        await prisma.bloodCrossMatch.updateMany({
          where: { unitId: iss.unitId, patientName: iss.patientName },
          data: {
            crossMatchResult: data.newResult,
          },
        });
      } catch (e) {
        console.warn("CrossMatch sync notice:", e);
      }
    }

    await logBloodBankActivity({
      module: "التوافق",
      action: `تغيير نتيجة التوافق إلى ${data.newResult === "COMPATIBLE" ? "متوافق" : "غير متوافق"}`,
      details: `تعديل سجل #${data.id} (${data.type})${data.reason ? ` — السبب: ${data.reason}` : ""}`,
      actorFallback: realActor,
      status: isNewIncompatible ? "warning" : "success",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      message: `تم تعديل نتيجة التوافق بنجاح إلى (${data.newResult === "COMPATIBLE" ? "متوافق تماماً ✓" : "غير متوافق ❌"})`,
    };
  } catch (error: any) {
    console.error("Error toggling cross match result:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء تعديل نتيجة التوافق" };
  }
}

// 6.8 تعديل شامل لكافة بيانات سجل فحص التوافق
export async function updateCrossMatchRecord(data: {
  id: number;
  type: "CROSS_MATCH" | "ISSUANCE";
  crossMatchResult: "COMPATIBLE" | "INCOMPATIBLE" | "EMERGENCY_UNMATCHED";
  patientName?: string;
  patientBloodGroup?: string;
  doctorName?: string;
  hospitalLocation?: string;
  testedBy?: string;
  notes?: string;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const isNewIncompatible = data.crossMatchResult === "INCOMPATIBLE";

    if (data.type === "CROSS_MATCH") {
      const existing = await prisma.bloodCrossMatch.findUnique({
        where: { id: data.id },
      });
      if (!existing) return { success: false, error: "السجل غير موجود" };

      await prisma.bloodCrossMatch.update({
        where: { id: data.id },
        data: {
          crossMatchResult: data.crossMatchResult,
          patientName: data.patientName?.trim() || existing.patientName,
          patientBloodGroup: data.patientBloodGroup?.trim() || existing.patientBloodGroup,
          doctorName: data.doctorName?.trim() || existing.doctorName,
          hospitalLocation: data.hospitalLocation?.trim() || existing.hospitalLocation,
          testedBy: data.testedBy?.trim() || existing.testedBy,
          notes: data.notes !== undefined ? data.notes.trim() : existing.notes,
        },
      });

      if (isNewIncompatible) {
        const unit = await prisma.bloodUnit.findUnique({ where: { id: existing.unitId } });
        if (unit && unit.status === "RESERVED") {
          await prisma.bloodUnit.update({
            where: { id: unit.id },
            data: {
              status: "AVAILABLE",
              notes: `الكيس متاح بالرصيد (تم استبعاده لعدم التطابق المناعي مع المريض: ${existing.patientName})`,
            },
          });
        }
        await prisma.bloodPatientCase.updateMany({
          where: { assignedBags: existing.bagNumber },
          data: { assignedBags: null },
        });
      }
    } else {
      const existing = await prisma.bloodIssuance.findUnique({
        where: { id: data.id },
      });
      if (!existing) return { success: false, error: "السجل غير موجود" };

      await prisma.bloodIssuance.update({
        where: { id: data.id },
        data: {
          crossMatchResult: data.crossMatchResult,
          patientName: data.patientName?.trim() || existing.patientName,
          patientBloodGroup: data.patientBloodGroup?.trim() || existing.patientBloodGroup,
          doctorName: data.doctorName?.trim() || existing.doctorName,
          hospitalLocation: data.hospitalLocation?.trim() || existing.hospitalLocation,
          issuedBy: data.testedBy?.trim() || existing.issuedBy,
          notes: data.notes !== undefined ? data.notes.trim() : existing.notes,
        },
      });
    }

    await logBloodBankActivity({
      module: "التوافق",
      action: `تعديل بيانات سجل التوافق (#${data.id})`,
      details: `المريض: ${data.patientName || "—"} | النتيجة: ${data.crossMatchResult}`,
      actorFallback: data.testedBy,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return { success: true, message: "تم حفظ وتحديث بيانات فحص التوافق بنجاح" };
  } catch (error: any) {
    console.error("Error updating cross match record:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء تعديل بيانات الفحص" };
  }
}

// 7. جلب سجلات الصرف (مع استبعاد أي فحص غير متوافق لمنع ظهوره في صفحة الصرف والمبيعات)
export async function getBloodIssuances(search?: string) {
  try {
    await ensureBloodBankTables();
    const where: any = {
      NOT: {
        crossMatchResult: "INCOMPATIBLE",
      },
    };
    if (search) {
      const q = search.trim();
      where.AND = [
        {
          OR: [
            { patientName: { contains: q } },
            { medicalRecordNo: { contains: q } },
            { issuanceNumber: { contains: q } },
            { unit: { bagNumber: { contains: q } } },
            { unit: { barcode: { contains: q } } },
          ],
        },
      ];
    }

    const issuances = await prisma.bloodIssuance.findMany({
      where,
      orderBy: { issuingDate: "desc" },
      include: { unit: true },
    });

    return { success: true, data: issuances };
  } catch (error: any) {
    console.error("Error fetching blood issuances:", error);
    return { success: false, error: "تعذر تحميل سجل الصرف" };
  }
}

// 8. سجل المتبرعين (Donors) - مع دعم البحث برقم التيوب (Line No)
export async function getBloodDonors(search?: string) {
  try {
    const where: any = {};
    if (search) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { nationalId: { contains: q } },
        { phone: { contains: q } },
        { donorCode: { contains: q } },
        { medicalNotes: { contains: q } },
      ];
    }

    const donors = await prisma.bloodDonor.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    // في حال البحث برقم خط الكيس أو التيوب (Line No) ولم يتم إيجاده مباشرة في بيانات المتبرع، نبحث في وحدات الدم التابعة للتبرع
    if (search && search.trim()) {
      const q = search.trim();
      const unitsWithLine = await prisma.bloodUnit.findMany({
        where: {
          sourceType: "DONOR",
          OR: [
            { lineNo: { contains: q } },
            { bagNumber: { contains: q } },
          ],
        },
      });

      if (unitsWithLine.length > 0) {
        const existingIds = new Set(donors.map((d) => d.id));
        for (const u of unitsWithLine) {
          if (u.supplierName) {
            const rawDonorCodeMatch = u.supplierName.match(/DNR-\d+/);
            const donorCode = rawDonorCodeMatch ? rawDonorCodeMatch[0] : null;
            if (donorCode) {
              const matchedDonor = await prisma.bloodDonor.findUnique({
                where: { donorCode },
              });
              if (matchedDonor && !existingIds.has(matchedDonor.id)) {
                donors.push(matchedDonor);
                existingIds.add(matchedDonor.id);
              }
            }
          }
        }
      }
    }

    return { success: true, data: donors };
  } catch (error: any) {
    console.error("Error fetching donors:", error);
    return { success: false, error: "تعذر تحميل قائمة المتبرعين" };
  }
}

/**
 * استخراج كود المشتق للسيريال الخارجي (مستقل عن سيريال التبرع الداخلي DN-)
 */
function getExternalComponentCode(component?: string): string {
  const c = (component || "").toLowerCase().trim();
  if (c.includes("platelet") || c.includes("plt") || c.includes("صفائح")) return "PLT";
  if (c.includes("cryo") || c.includes("كرايو")) return "CRYO";
  if (c.includes("ffp")) return "FFP";
  if (c.includes("csp")) return "CSP";
  if (c.includes("fp") || c.includes("plasma") || c.includes("بلازما")) return "PLS";
  if (c.includes("whole") || c.includes("كامل")) return "WB";
  return "RBC";
}

/**
 * توليد الرقم التسلسلي القادم لأكياس الدم المتتابعة (Serial Numbering):
 * - التبرع الداخلي (DONOR): DN-YYYY-XXXX (مثال: DN-2026-0001)
 * - التوريد الخارجي (OUTSOURCE): سيريال مستقل لكل مشتق EXT-<COMP>-YYYY-XXXX (مثال: EXT-RBC-2026-0001, EXT-FFP-2026-0001)
 */
export async function getNextSequentialBagNumber(options?: {
  sourceType?: string;
  component?: string;
}): Promise<string> {
  const year = new Date().getFullYear();
  const isOutsource = options?.sourceType === "OUTSOURCE";
  const prefix = isOutsource
    ? `EXT-${getExternalComponentCode(options?.component)}-${year}-`
    : `DN-${year}-`;

  try {
    const units = await prisma.bloodUnit.findMany({
      where: {
        bagNumber: {
          startsWith: prefix,
        },
      },
      select: { bagNumber: true },
    });

    let maxSeq = 0;
    for (const u of units) {
      const rest = u.bagNumber.slice(prefix.length);
      const match = rest.match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSeq && num < 9000) {
          maxSeq = num;
        }
      }
    }

    let nextSeq = maxSeq + 1;
    let candidate = `${prefix}${String(nextSeq).padStart(4, "0")}`;

    // ضمان عدم تكرار أي رقم مسجل
    let exists = await prisma.bloodUnit.findFirst({
      where: {
        OR: [
          { bagNumber: candidate },
          { bagNumber: { startsWith: `${candidate}-` } },
        ],
      },
    });

    while (exists) {
      nextSeq++;
      candidate = `${prefix}${String(nextSeq).padStart(4, "0")}`;
      exists = await prisma.bloodUnit.findFirst({
        where: {
          OR: [
            { bagNumber: candidate },
            { bagNumber: { startsWith: `${candidate}-` } },
          ],
        },
      });
    }

    return candidate;
  } catch (error) {
    console.error("Error getting next sequential bag number:", error);
    const count = await prisma.bloodUnit.count().catch(() => 0);
    return `${prefix}${String(count + 1).padStart(4, "0")}`;
  }
}

export async function createBloodDonor(data: {
  name: string;
  nationalId?: string;
  phone?: string;
  gender?: string;
  age?: number;
  bloodGroup?: string;
  medicalNotes?: string;
  lineNo?: string;
  lotNumber?: string;
  bagNumber?: string;
}) {
  try {
    await ensureBloodBankTables();
    // توليد كود المتبرع بشكل آمن بدون race condition
    const lastDonor = await prisma.bloodDonor.findFirst({
      orderBy: { id: "desc" },
      select: { id: true },
    });
    let seq = 1001 + (lastDonor?.id ?? 0);
    let donorCode = `DNR-${seq}`;
    while (await prisma.bloodDonor.findUnique({ where: { donorCode }, select: { id: true } })) {
      seq++;
      donorCode = `DNR-${seq}`;
    }
    const cleanLineNo = data.lineNo?.trim() || null;
    const cleanLotNo = data.lotNumber?.trim() || null;
    const cleanBagNo = data.bagNumber?.trim() || (await getNextSequentialBagNumber());

    let notes = data.medicalNotes?.trim() || "";
    if (cleanLineNo || cleanLotNo) {
      notes = `${notes} [تيوب: #${cleanLineNo || '—'} | لوت: #${cleanLotNo || '—'} | كيس: #${cleanBagNo}]`.trim();
    }

    const hasDonation = Boolean(cleanLineNo || data.bagNumber || cleanLotNo);
    const isUndetected =
      !data.bloodGroup ||
      data.bloodGroup.includes("Undetected") ||
      data.bloodGroup.includes("لم تحدد");
    const storedDonorBloodGroup = isUndetected ? "لم تحدد (Undetected)" : data.bloodGroup;
    const storedUnitBloodGroup = isUndetected ? "PENDING" : (data.bloodGroup || "PENDING");

    const donor = await prisma.bloodDonor.create({
      data: {
        donorCode,
        name: data.name.trim(),
        nationalId: data.nationalId?.trim() || null,
        phone: data.phone?.trim() || null,
        gender: data.gender || "MALE",
        age: data.age || null,
        bloodGroup: storedDonorBloodGroup,
        donationCount: hasDonation ? 1 : 0,
        lastDonationDate: hasDonation ? new Date() : null,
        medicalNotes: notes || null,
      },
    });

    const realActor = await getCurrentActorName();
    // إذا تم إدخال رقم التيوب أو رقم الكيس، يتم إنشاء كيس الدم فوراً تحت الحجر والفحص السيرولوجي
    if (hasDonation) {
      const barcode = `BC-${Date.now().toString().slice(-6)}`;
      await prisma.bloodUnit.create({
        data: {
          bagNumber: cleanBagNo,
          lineNo: cleanLineNo,
          lotNumber: cleanLotNo,
          barcode: barcode,
          bloodGroup: storedUnitBloodGroup,
          component: "Whole Blood (دم كامل)",
          unitsCount: 1,
          volumeMl: 450,
          sourceType: "DONOR",
          supplierName: `تبرع: ${data.name.trim()} (${donor.donorCode})`,
          donationDate: new Date(),
          receivedDate: new Date(),
          expiryDate: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000),
          status: "QUARANTINED",
          storageLocation: "ثلاجة بنك الدم - قسم الحجر والفصل",
          chemistName: realActor,
          notes: `سحب تبرع داخلي - المتبرع: ${data.name.trim()}${cleanLineNo ? ` [رقم التيوب: #${cleanLineNo}]` : ""}${cleanLotNo ? ` [لوت: #${cleanLotNo}]` : ""}`,
        },
      });
    }

    await logBloodBankActivity({
      module: "المتبرعين",
      action: `تسجيل متبرع جديد (${data.name.trim()})`,
      details: `المتبرع "${data.name.trim()}" (${donor.donorCode}) فصيلة ${storedDonorBloodGroup}${hasDonation ? ` — كيس #${cleanBagNo}` : ""}`,
      actorFallback: realActor,
      status: "success",
      dedupeId: `bb-donor-${donor.id}`,
    });

    revalidatePath("/blood-bank");
    return { success: true, data: donor };
  } catch (error: any) {
    console.error("Error creating donor:", error);
    if (error?.code === "P2002") {
      return { success: false, error: "الرقم القومي أو كود المتبرع مسجل مسبقاً في قاعدة البيانات." };
    }
    return { success: false, error: `تعذر تسجيل المتبرع: ${error?.message || "خطأ غير معروف"}` };
  }
}

let isBloodBankDataSeeded = false;

// 9. بذر البيانات المبدئية الحقيقية من شيت جوجل في حال كان النظام فارغاً
export async function seedBloodBankInitialData() {
  if (isBloodBankDataSeeded) {
    return { success: true, message: "البيانات موجودة بالفعل" };
  }
  try {
    const count = await prisma.bloodUnit.count();
    if (count === 0) {
      const sampleBags = [
        {
          bagNumber: "111",
          lineNo: "B22222",
          barcode: "*H111B+*",
          bloodGroup: "B+",
          component: "Packed Rbcs sagM",
          supplierName: "م. الشبراويشى",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2026-11-25"),
          storageLocation: "ثلاجة 1 - رف B",
          chemistName: "د. هاني عثمان",
        },
        {
          bagNumber: "222",
          lineNo: "K45555",
          barcode: "*H222B+*",
          bloodGroup: "B+",
          component: "Packed Rbcs irradiated",
          supplierName: "المصل واللقاح",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2027-11-25"),
          storageLocation: "ثلاجة 1 - رف B",
          chemistName: "د. هاني عثمان",
        },
        {
          bagNumber: "4545",
          lineNo: "H142254",
          barcode: "*H4545O+*",
          bloodGroup: "O+",
          component: "Packed Rbcs filter",
          supplierName: "المركز القومي لخدمات نقل الدم",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2026-11-25"),
          storageLocation: "ثلاجة 2 - رف O",
          chemistName: "د. أحمد خليل",
        },
        {
          bagNumber: "4586",
          lineNo: "K145625",
          barcode: "*H4586A-*",
          bloodGroup: "A-",
          component: "Packed Rbcs sagM",
          supplierName: "م. الشبراويشى",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2026-11-25"),
          storageLocation: "ثلاجة 3 - رف الفصائل السالبة",
          chemistName: "د. سارة جلال",
        },
        {
          bagNumber: "55",
          lineNo: "K145626",
          barcode: "*H55B+*",
          bloodGroup: "B+",
          component: "FFP",
          supplierName: "المصل واللقاح",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2027-11-25"),
          storageLocation: "ديب فريزر البلازما (-30 م)",
          chemistName: "د. هاني عثمان",
        },
        {
          bagNumber: "88",
          lineNo: "K145627",
          barcode: "*H88B+*",
          bloodGroup: "B+",
          component: "FP",
          supplierName: "مستشفى الزراعيين",
          donationDate: new Date("2026-10-20"),
          expiryDate: new Date("2028-11-25"),
          storageLocation: "ديب فريزر البلازما (-30 م)",
          chemistName: "د. هاني عثمان",
        },
        {
          bagNumber: "301",
          lineNo: "CP301",
          barcode: "*H301A+*",
          bloodGroup: "A+",
          component: "Packed Rbcs cpda",
          supplierName: "المركز القومي لخدمات نقل الدم",
          donationDate: new Date("2026-10-22"),
          expiryDate: new Date("2026-11-27"),
          storageLocation: "ثلاجة 2 - رف A",
          chemistName: "د. أحمد خليل",
        },
        {
          bagNumber: "401",
          lineNo: "CR401",
          barcode: "*H401AB+*",
          bloodGroup: "AB+",
          component: "CRYO",
          supplierName: "مستشفى الزراعيين",
          donationDate: new Date("2026-10-21"),
          expiryDate: new Date("2027-10-21"),
          storageLocation: "ديب فريزر الكرايو (-30 م)",
          chemistName: "د. سارة جلال",
        },
      ];

      for (const b of sampleBags) {
        await prisma.bloodUnit.create({
          data: {
            bagNumber: b.bagNumber,
            lineNo: b.lineNo,
            barcode: b.barcode,
            bloodGroup: b.bloodGroup,
            component: b.component,
            unitsCount: 1,
            volumeMl: 450,
            sourceType: "OUTSOURCE",
            supplierName: b.supplierName,
            donationDate: b.donationDate,
            expiryDate: b.expiryDate,
            status: "AVAILABLE",
            storageLocation: b.storageLocation,
            chemistName: b.chemistName,
          },
        });
      }
    }

    // التحقق من وجود أكياس دم كامل بانتظار فصل المشتقات في المعمل
    const rawDonorExists = await prisma.bloodUnit.findFirst({
      where: {
        OR: [
          { sourceType: "DONOR" },
          { bloodGroup: "PENDING" },
          { component: { contains: "Whole" } },
          { component: { contains: "كامل" } },
        ],
      },
    });

    if (!rawDonorExists) {
      const now = new Date();
      const exp = new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000);
      const rawBags = [
        {
          bagNumber: "DN-2026-0101",
          lineNo: "TL-882101",
          barcode: "*HDN-2026-0101PENDING*",
          bloodGroup: "PENDING",
          component: "Whole Blood (دم كامل خام - كيس ثلاثي)",
          sourceType: "DONOR",
          supplierName: "تبرع: مصطفى محمود أحمد",
          status: "QUARANTINED",
          storageLocation: "ثلاجة الحجر والفحص (Quarantine)",
          chemistName: "فني سحب التبرع",
          donationDate: now,
          expiryDate: exp,
        },
        {
          bagNumber: "DN-2026-0102",
          lineNo: "TL-882102",
          barcode: "*HDN-2026-0102PENDING*",
          bloodGroup: "PENDING",
          component: "Whole Blood (دم كامل خام - كيس رباعي)",
          sourceType: "DONOR",
          supplierName: "تبرع: أحمد كريم عبد الله",
          status: "QUARANTINED",
          storageLocation: "ثلاجة الحجر والفحص (Quarantine)",
          chemistName: "فني سحب التبرع",
          donationDate: now,
          expiryDate: exp,
        },
      ];

      for (const r of rawBags) {
        await prisma.bloodUnit.create({
          data: {
            bagNumber: r.bagNumber,
            lineNo: r.lineNo,
            barcode: r.barcode,
            bloodGroup: r.bloodGroup,
            component: r.component,
            unitsCount: 1,
            volumeMl: 450,
            sourceType: r.sourceType,
            supplierName: r.supplierName,
            status: r.status,
            storageLocation: r.storageLocation,
            chemistName: r.chemistName,
            donationDate: r.donationDate,
            expiryDate: r.expiryDate,
          },
        }).catch(() => null);
      }
    }

    isBloodBankDataSeeded = true;
    return { success: true };
  } catch (error: any) {
    console.error("Error seeding blood bank data:", error);
    return { success: false, error: "تعذر بذر البيانات المبدئية" };
  }
}

// 10. تسجيل سحب كيس دم جديد من المتبرع (المرحلة الأولى: فصيلة PENDING وحالة QUARANTINED)
export async function recordDonorPhlebotomy(data: {
  donorId: number;
  bagNumber?: string;
  lineNo?: string;
  bagType?: string;
  volumeMl?: number;
  chemistName?: string;
  notes?: string;
}) {
  try {
    const donor = await prisma.bloodDonor.findUnique({
      where: { id: data.donorId },
    });

    if (!donor) {
      return { success: false, error: "المتبرع غير موجود في قاعدة البيانات." };
    }

    // رقم الكيس: إذا لم يدخله المستخدم نقترح رقماً تسلسلياً متتابعاً
    const bagNumber = data.bagNumber?.trim() || (await getNextSequentialBagNumber());
    const barcode = `*H${bagNumber}PENDING*`;

    // تحقق من عدم تكرار رقم الكيس
    const existing = await prisma.bloodUnit.findFirst({
      where: {
        OR: [{ bagNumber }, { barcode }],
      },
    });

    if (existing) {
      return { success: false, error: `كيس الدم برقم ${bagNumber} مسجل مسبقاً، يرجى كتابة رقم كيس مختلف.` };
    }

    const now = new Date();
    const isSagmBag = (data.bagType || "").toLowerCase().includes("sagm");
    // مدة صلاحية SAGM = 42 يوماً، و CPDA / باقي أكياس الدم = 35 يوماً
    const expiryDate = new Date(now.getTime() + (isSagmBag ? 42 : 35) * 24 * 60 * 60 * 1000);

    const finalLineNo = data.lineNo?.trim() || null;
    const realPhlebotomist = await getCurrentActorName(data.chemistName);

    const newUnit = await prisma.bloodUnit.create({
      data: {
        bagNumber,
        lineNo: finalLineNo,
        barcode,
        bloodGroup: "PENDING", // الفصيلة قيد الفحص المعملي
        component: data.bagType || "Whole Blood (دم كامل خام)",
        unitsCount: 1,
        volumeMl: data.volumeMl || 450,
        sourceType: "DONOR",
        supplierName: `تبرع: ${donor.name} (${donor.donorCode})`,
        receivedDate: now,
        donationDate: now,
        expiryDate,
        status: "QUARANTINED", // تحت الحجر والفحص المعملي
        storageLocation: "ثلاجة الحجر والفحص (Quarantine)",
        chemistName: realPhlebotomist,
        notes: data.notes?.trim() || `تم السحب من المتبرع ${donor.name}. رقم التيوب: ${finalLineNo || "غير مسجل"}`,
      },
    });

    // إنشاء سجل مبدئي لعينات السيرولوجي (الأنبوبتين) بانتظار الاستلام والفحص في معمل السيرولوجي
    await ensureBloodBankTables();
    try {
      await prisma.bloodSerologyTest.create({
        data: {
          bagNumber,
          barcode,
          hiv: "NEGATIVE",
          hcv: "NEGATIVE",
          hbsAg: "NEGATIVE",
          syphilis: "NEGATIVE",
          resultStatus: "PENDING",
          sampleReceived: false,
          serologyBloodGroup: null,
          notes: "بانتظار استلام أنبوبتي السيرولوجي من قسم التبرع",
        },
      });
    } catch (serErr) {
      console.warn("Initial serology record warning:", serErr);
    }

    // تحديث سجل المتبرع وتوثيق رقم التيوب ورقم الكيس للاستدلال
    const existingNotes = donor.medicalNotes || "";
    const lineTag = finalLineNo ? `[تيوب: #${finalLineNo} | كيس: #${bagNumber}]` : `[كيس: #${bagNumber}]`;
    const updatedNotes = existingNotes ? `${existingNotes} - ${lineTag}` : lineTag;

    await prisma.bloodDonor.update({
      where: { id: donor.id },
      data: {
        donationCount: donor.donationCount + 1,
        lastDonationDate: now,
        medicalNotes: updatedNotes,
      },
    });

    await logBloodBankActivity({
      module: "التبرع",
      action: `سحب كيس دم من متبرع (#${bagNumber})`,
      details: `سحب كيس #${bagNumber} (${data.bagType || "Whole Blood"}) من المتبرع "${donor.name}" (${donor.donorCode})${finalLineNo ? ` | تيوب: #${finalLineNo}` : ""}`,
      actorFallback: realPhlebotomist,
      status: "success",
      dedupeId: `bb-unit-${newUnit.id}`,
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: newUnit,
      message: `تم بنجاح سحب وتسجيل كيس الدم (${bagNumber}) ونقله لقسم المشتقات والفحص تحت الحجر المعملي (الفصيلة: قيد الفحص).`,
    };
  } catch (error: any) {
    console.error("Error in recordDonorPhlebotomy:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء تسجيل عملية السحب." };
  }
}

// 11. اعتماد الفصيلة وفصل المشتقات (المرحلة الثانية: قسم المعمل والمشتقات)
export async function processDonationBagAndComponents(data: {
  unitId: number;
  confirmedBloodGroup: string; // A+, A-, B+, B-, AB+, AB-, O+, O-
  separateComponents: boolean;
  selectedComponents?: ("PACKED_RBC" | "FFP" | "FP" | "PLATELETS" | "CRYO" | "CSP")[];
  plateletBagsCount?: number; // استخراج من 4 إلى 6 أكياس صفائح من الجلسة الواحدة (كل كيس يعادل 6 وحدات)
  chemistName?: string;
  serologyStatus?: "PASSED" | "FAILED";
  releaseImmediately?: boolean;
  inlineSerologyResults?: {
    hiv: "NEGATIVE" | "POSITIVE";
    hcv: "NEGATIVE" | "POSITIVE";
    hbsAg: "NEGATIVE" | "POSITIVE";
    syphilis: "NEGATIVE" | "POSITIVE";
  };
  notes?: string;
}) {
  try {
    const unit = await prisma.bloodUnit.findUnique({
      where: { id: data.unitId },
    });

    if (!unit) {
      return { success: false, error: "كيس الدم المطلوب غير موجود." };
    }

    const bloodGroup = data.confirmedBloodGroup.trim();
    if (!bloodGroup || bloodGroup === "PENDING") {
      return { success: false, error: "يرجى تحديد نتيجة الفصيلة المعتمدة من المعمل (ABO/Rh)." };
    }

    const isPassed = data.serologyStatus !== "FAILED";
    // المشتقات المفصولة من التبرع تبقى في حالة PENDING_SEROLOGY حتى انتهاء السيرولوجي + Double Check + استلام الصرف
    // إلا إذا تم تفعيل الإفراج الفوري المعتمد (في النسخة المصغرة) وكانت النتيجة سليمة
    const finalStatus = !isPassed
      ? "DISCARDED"
      : data.releaseImmediately
        ? "AVAILABLE"
        : unit.sourceType === "DONOR"
          ? "PENDING_SEROLOGY"
          : "AVAILABLE";
    const now = new Date();
    const chemist = await getCurrentActorName(data.chemistName);

    // إذا كان التبرع مرتبط بمتبرع ولم تكن فصيلته مسجلة أو كانت لم تحدد، نحدث فصيلة المتبرع في جدول المتبرعين تلقائياً
    if (unit.supplierName) {
      const match = unit.supplierName.match(/DNR-\d+/);
      try {
        if (match) {
          const donorCode = match[0];
          await prisma.bloodDonor.updateMany({
            where: {
              donorCode,
              OR: [
                { bloodGroup: null },
                { bloodGroup: "" },
                { bloodGroup: "PENDING" },
                { bloodGroup: "لم تحدد (Undetected)" },
                { bloodGroup: { contains: "Undetected" } },
                { bloodGroup: { contains: "لم تحدد" } },
              ],
            },
            data: { bloodGroup },
          });
        } else if (unit.sourceType === "DONOR") {
          const cleanName = unit.supplierName.replace(/^تبرع:\s*/, "").split("(")[0].trim();
          if (cleanName) {
            await prisma.bloodDonor.updateMany({
              where: {
                name: cleanName,
                OR: [
                  { bloodGroup: null },
                  { bloodGroup: "" },
                  { bloodGroup: "PENDING" },
                  { bloodGroup: "لم تحدد (Undetected)" },
                  { bloodGroup: { contains: "Undetected" } },
                  { bloodGroup: { contains: "لم تحدد" } },
                ],
              },
              data: { bloodGroup },
            });
          }
        }
      } catch {
        // ignore
      }
    }

    // بالنسبة لأكياس التبرع: لا يتم اعتماد السيرولوجي تلقائياً عند الفصل، بل نضمن وجود سجل PENDING بانتظار معمل السيرولوجي
    await ensureBloodBankTables();
    try {
      const cleanBaseForSer = unit.bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();
      const existingSer = await prisma.bloodSerologyTest.findFirst({
        where: { OR: [{ bagNumber: unit.bagNumber }, { bagNumber: cleanBaseForSer }] },
      });
      if (!existingSer && unit.sourceType === "DONOR") {
        await prisma.bloodSerologyTest.create({
          data: {
            bagNumber: cleanBaseForSer,
            barcode: `*H${cleanBaseForSer}${data.inlineSerologyResults ? bloodGroup : "PENDING"}*`,
            hiv: data.inlineSerologyResults?.hiv || "NEGATIVE",
            hcv: data.inlineSerologyResults?.hcv || "NEGATIVE",
            hbsAg: data.inlineSerologyResults?.hbsAg || "NEGATIVE",
            syphilis: data.inlineSerologyResults?.syphilis || "NEGATIVE",
            resultStatus: data.inlineSerologyResults ? (isPassed ? "PASSED" : "FAILED") : !isPassed ? "FAILED" : "PENDING",
            sampleReceived: Boolean(data.inlineSerologyResults),
            serologyBloodGroup: data.inlineSerologyResults ? bloodGroup : null,
            notes: data.inlineSerologyResults
              ? "تم اعتماد السيرولوجي والفصيلة مباشرة من شاشة المعمل الموحدة"
              : "تم فصل المشتقات وبانتظار استلام وفحص السيرولوجي",
          },
        });
      } else if (existingSer && data.inlineSerologyResults) {
        await prisma.bloodSerologyTest.update({
          where: { id: existingSer.id },
          data: {
            hiv: data.inlineSerologyResults.hiv,
            hcv: data.inlineSerologyResults.hcv,
            hbsAg: data.inlineSerologyResults.hbsAg,
            syphilis: data.inlineSerologyResults.syphilis,
            resultStatus: isPassed ? "PASSED" : "FAILED",
            sampleReceived: true,
            serologyBloodGroup: bloodGroup,
            notes: "تم اعتماد السيرولوجي والفصيلة مباشرة من شاشة المعمل الموحدة",
          },
        });
      }
    } catch {
      // ignore
    }

    const createdUnits: any[] = [];

    if (data.separateComponents && data.selectedComponents && data.selectedComponents.length > 0) {
      // تحديد نوع الكيس: SAGM فقط = 42 يوماً، بينما CPDA وأي دم آخر = 35 يوماً
      const compLower = (unit.component || "").toLowerCase();
      const notesLower = (unit.notes || "").toLowerCase();
      const isSagmUnit = compLower.includes("sagm") || notesLower.includes("sagm");
      const isCpdaUnit = compLower.includes("cpda") || notesLower.includes("cpda");

      // فصل الكيس إلى مشتقات طبية
      const compConfig: Record<string, { name: string; suffix: string; days: number; vol: number; loc: string }> = {
        PACKED_RBC: {
          name: isSagmUnit ? "Packed Rbcs sagM" : isCpdaUnit ? "PRBCS CPDA" : "Packed RBCs",
          suffix: "RBC",
          days: isSagmUnit ? 42 : 35,
          vol: 280,
          loc: "ثلاجة بنك الدم الرئيسية - رف 1",
        },
        FFP: {
          name: "FFP",
          suffix: "FFP",
          days: 365,
          vol: 200,
          loc: "ديب فريزر البلازما (-30°C)",
        },
        FP: {
          name: "FP",
          suffix: "FP",
          days: 365,
          vol: 200,
          loc: "ديب فريزر البلازما (-30°C)",
        },
        PLATELETS: {
          name: "Platelets",
          suffix: "PLT",
          days: 5,
          vol: 60,
          loc: "حاضنة وهزاز الصفائح (22°C)",
        },
        CRYO: {
          name: "CRYO",
          suffix: "CRYO",
          days: 365,
          vol: 30,
          loc: "ديب فريزر البلازما (-30°C)",
        },
        CSP: {
          name: "CSP",
          suffix: "CSP",
          days: 365,
          vol: 200,
          loc: "ديب فريزر البلازما (-30°C)",
        },
      };

      // إزالة أي لواحق قديمة أو متكررة لتجنب تكرار -RBC-RBC
      const cleanBaseBag = unit.bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();
      const isExternalUnit = unit.sourceType === "OUTSOURCE";
      const preservedExternalExpiry = isExternalUnit && unit.expiryDate ? new Date(unit.expiryDate) : null;
      const preservedExternalReceived = isExternalUnit && unit.receivedDate ? new Date(unit.receivedDate) : now;
      // تاريخ الأساس لحساب الصلاحية لأكياس المتبرعين هو تاريخ السحب الفعلي (donationDate) وليس تاريخ التحاليل
      const collectionBaseDate = unit.donationDate
        ? new Date(unit.donationDate)
        : unit.receivedDate
          ? new Date(unit.receivedDate)
          : now;

      // تحويل الكيس الأساسي ليصبح أول مشتق (غالباً كرات الدم الحمراء)
      const primaryType = data.selectedComponents[0];
      const primaryCfg = compConfig[primaryType] || compConfig.PACKED_RBC;
      const primaryExpiry =
        preservedExternalExpiry ||
        new Date(collectionBaseDate.getTime() + primaryCfg.days * 24 * 60 * 60 * 1000);
      const isAlreadyFinishedExternalSingle =
        isExternalUnit &&
        data.selectedComponents.length === 1 &&
        Boolean(unit.component) &&
        !unit.component.toLowerCase().includes("whole") &&
        !unit.component.includes("كامل");
      const primaryBagNumber = isAlreadyFinishedExternalSingle
        ? unit.bagNumber
        : `${cleanBaseBag}-${primaryCfg.suffix}`;
      const primaryBarcode = `*H${primaryBagNumber}${bloodGroup}*`;

      const updatedPrimary = await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          bagNumber: primaryBagNumber,
          barcode: primaryBarcode,
          bloodGroup,
          component: isAlreadyFinishedExternalSingle ? unit.component : primaryCfg.name,
          volumeMl: isAlreadyFinishedExternalSingle ? (unit.volumeMl || primaryCfg.vol) : primaryCfg.vol,
          status: finalStatus,
          expiryDate: primaryExpiry,
          storageLocation: primaryCfg.loc,
          chemistName: chemist,
          notes: isExternalUnit
            ? `كيس وارد خارجي معتمد (${primaryBagNumber}). فصيلة معتمدة: ${bloodGroup}`
            : `مشتق مفصول من الكيس الخام (${cleanBaseBag}). فصيلة معتمدة: ${bloodGroup}`,
        },
      });
      createdUnits.push(updatedPrimary);

      // إنشاء باقي المشتقات المختارة
      for (let i = 1; i < data.selectedComponents.length; i++) {
        const secType = data.selectedComponents[i];
        const secCfg = compConfig[secType];
        if (!secCfg) continue;

        // دعم استخراج جلسة صفائح كاملة (من 4 إلى 6 أكياس صفائح من الجلسة الواحدة، كل كيس يعادل 6 وحدات)
        if (secType === "PLATELETS" && data.plateletBagsCount && data.plateletBagsCount > 1) {
          const count = Math.min(Math.max(data.plateletBagsCount, 1), 6);
          for (let p = 1; p <= count; p++) {
            const secBag = `${cleanBaseBag}-PLT-${p}`;
            const secBarcode = `*H${secBag}${bloodGroup}*`;
            const secExpiry = preservedExternalExpiry || new Date(collectionBaseDate.getTime() + secCfg.days * 24 * 60 * 60 * 1000);

            try {
              const newComp = await prisma.bloodUnit.create({
                data: {
                  bagNumber: secBag,
                  lineNo: unit.lineNo,
                  lotNumber: unit.lotNumber,
                  barcode: secBarcode,
                  bloodGroup,
                  component: secCfg.name,
                  unitsCount: 6, // كل كيس يعادل 6 وحدات وفقاً لاشتراطات العميل
                  volumeMl: secCfg.vol,
                  sourceType: unit.sourceType || "DONOR",
                  supplierName: unit.supplierName,
                  donationDate: unit.donationDate,
                  receivedDate: preservedExternalReceived,
                  expiryDate: secExpiry,
                  status: finalStatus,
                  storageLocation: secCfg.loc,
                  chemistName: chemist,
                  notes: `جلسة صفائح مركزة (كيس ${p} من ${count} - يعادل 6 وحدات). مفصول من الكيس الخام (${cleanBaseBag}). فصيلة معتمدة: ${bloodGroup}`,
                },
              });
              createdUnits.push(newComp);
            } catch (e: any) {
              console.error("Error creating child platelet bag:", e);
            }
          }
        } else {
          const secBag = `${cleanBaseBag}-${secCfg.suffix}`;
          const secBarcode = `*H${secBag}${bloodGroup}*`;
          const secExpiry = preservedExternalExpiry || new Date(collectionBaseDate.getTime() + secCfg.days * 24 * 60 * 60 * 1000);

          try {
            const newComp = await prisma.bloodUnit.create({
              data: {
                bagNumber: secBag,
                lineNo: unit.lineNo,
                lotNumber: unit.lotNumber,
                barcode: secBarcode,
                bloodGroup,
                component: secCfg.name,
                unitsCount: 1,
                volumeMl: secCfg.vol,
                sourceType: unit.sourceType || "DONOR",
                supplierName: unit.supplierName,
                donationDate: unit.donationDate,
                receivedDate: preservedExternalReceived,
                expiryDate: secExpiry,
                status: finalStatus,
                storageLocation: secCfg.loc,
                chemistName: chemist,
                notes: `مشتق مفصول من الكيس الخام (${cleanBaseBag}). فصيلة معتمدة: ${bloodGroup}`,
              },
            });
            createdUnits.push(newComp);
          } catch (e: any) {
            console.error("Error creating child component:", e);
          }
        }
      }
    } else {
      // إبقاء الكيس كدم كامل Whole Blood وتحديث فصيلته وحالته
      const barcode = `*H${unit.bagNumber}${bloodGroup}*`;
      const updatedUnit = await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          bloodGroup,
          barcode,
          status: finalStatus,
          storageLocation: "ثلاجة بنك الدم الرئيسية - رف 1",
          chemistName: chemist,
          notes: `كيس دم كامل معتمد الفصيلة: ${bloodGroup}. الفحص الفيروسي: ${isPassed ? "سليم" : "راسب"}`,
        },
      });
      createdUnits.push(updatedUnit);
    }

    await logBloodBankActivity({
      module: "المشتقات",
      action: `اعتماد فصيلة (${bloodGroup}) وفصل ${createdUnits.length} مشتق`,
      details: `الكيس الأصلي #${unit.bagNumber} -> الفصيلة المعتمدة: ${bloodGroup} | المشتقات الناتجة (${createdUnits.length}): ${createdUnits.map((u) => `${u.bagNumber} (${u.component})`).join("، ")}`,
      actorFallback: chemist,
      status: isPassed ? "success" : "warning",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: createdUnits,
      message: unit.sourceType === "DONOR"
        ? `تم تحديد الفصيلة (${bloodGroup}) وفصل ${createdUnits.length} مشتق بنجاح. تبقى المشتقات معزولة (بانتظار السيرولوجي والمطابقة المزدوجة) قبل تسليمها للصرف.`
        : `تم اعتماد فصيلة الدم (${bloodGroup}) وفصل ${createdUnits.length} مشتق طبي بنجاح، وتحويل الأكياس إلى المخزون المتاح للصرف.`,
    };
  } catch (error: any) {
    console.error("Error in processDonationBagAndComponents:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء معالجة وفصل المشتقات." };
  }
}

// =========================================================================
// وثيقة متطلبات العميل المعتمدة (SRD - Blood Bank Software Requirements)
// =========================================================================

// 2. تسجيل طلب / حالة جديدة (Registration - Section 1)
export async function createPatientCase(data: {
  patientName: string;
  medicalRecordNo?: string;
  nationalId?: string;
  phone?: string;
  bloodGroup?: string;
  requestedComponent: string;
  requestedUnits?: number;
  hospitalLocation?: string;
  doctorName?: string;
  financialAction?: string;
  priority?: string;
  notes?: string;
  registeredBy?: string;
}) {
  try {
    await ensureBloodBankTables(true); // force sync every time to ensure all columns exist
    const session = await getAuthSession();
    const isDirector = Boolean(
      session?.isDeveloper ||
      session?.isAdmin ||
      session?.role === "BLOOD_BANK_ADMIN" ||
      session?.permissions?.includes("*")
    );

    const caseNumber = await generateUniqueCaseNumber();
    const medicalRecordNo = data.medicalRecordNo?.trim() || (await generateUniqueMedicalRecordNumber());
    const now = new Date().toISOString();
    const sampleConfirmed = isDirector ? 1 : 0;
    const sampleConfirmedBy = isDirector ? (session?.name || "مدير بنك الدم") : null;
    const sampleConfirmedAt = isDirector ? now : null;
    const registeredBy = await getCurrentActorName(data.registeredBy);

    // Use raw SQL to avoid Prisma Client column mismatch on remote DB
    await prisma.$executeRawUnsafe(
      `INSERT INTO "BloodPatientCase" (
        "caseNumber", "patientName", "medicalRecordNo", "nationalId", "phone",
        "bloodGroup", "requestedComponent", "requestedUnits", "hospitalLocation",
        "doctorName", "financialAction", "priority", "status", "notes",
        "registeredBy", "sampleConfirmed", "sampleConfirmedBy", "sampleConfirmedAt",
        "isMotherBaby", "createdAt", "updatedAt"
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`,
      caseNumber,
      data.patientName.trim(),
      medicalRecordNo,
      data.nationalId?.trim() || null,
      data.phone?.trim() || null,
      data.bloodGroup || null,
      data.requestedComponent,
      data.requestedUnits || 1,
      data.hospitalLocation?.trim() || "القسم الداخلي / الطوارئ",
      data.doctorName?.trim() || null,
      data.financialAction || "CASH",
      data.priority || "NORMAL",
      "PENDING",
      data.notes?.trim() || null,
      registeredBy,
      sampleConfirmed,
      sampleConfirmedBy,
      sampleConfirmedAt,
      now,
      now
    );

    // Retrieve the newly created case
    const newCase = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BloodPatientCase" WHERE "caseNumber" = ? LIMIT 1`,
      caseNumber
    );

    await logBloodBankActivity({
      module: "الاستقبال",
      action: `تسجيل طلب دم مريض (${caseNumber})`,
      details: `المريض "${data.patientName.trim()}" | فصيلة: ${data.bloodGroup || "—"} | المطلوب: ${data.requestedComponent} (${data.requestedUnits || 1})`,
      actorFallback: registeredBy,
      status: "info",
      dedupeId: newCase[0]?.id ? `bb-case-${newCase[0].id}` : undefined,
    });

    revalidatePath("/blood-bank");
    return { success: true, data: newCase[0] ?? { caseNumber, patientName: data.patientName } };
  } catch (error: any) {
    console.error("Error creating patient case:", error);
    return { success: false, error: `تعذر تسجيل الحالة في الاستقبال (${error?.message || "خطأ غير معروف"})` };
  }
}

// 2.1 تأكيد استلام العينة للحالة المسجلة من قِبل مدير بنك الدم
export async function confirmPatientCaseSample(caseId: number) {
  try {
    await ensureBloodBankTables();
    const session = await getAuthSession();
    // برنامج الدم المصغر (Lite) يعمل بدون تسجيل دخول، لذا يُسمح للمستخدم غير المسجّل
    // بتأكيد استلام العينة مثل مدير بنك الدم (بينما يظل الشرط قائماً عند وجود مستخدم مسجّل).
    const isDirector = Boolean(
      !session?.authenticated ||
      session?.isDeveloper ||
      session?.isAdmin ||
      session?.role === "BLOOD_BANK_ADMIN" ||
      session?.permissions?.includes("*")
    );

    if (!isDirector) {
      return { success: false, error: "فقط مدير بنك الدم يمكنه تأكيد استلام العينة" };
    }

    const updated = await prisma.bloodPatientCase.update({
      where: { id: caseId },
      data: {
        sampleConfirmed: true,
        sampleConfirmedBy: session?.name || "مدير بنك الدم",
        sampleConfirmedAt: new Date(),
      },
    });

    await logBloodBankActivity({
      module: "الاستقبال",
      action: `تأكيد استلام عينة مريض (${updated.caseNumber})`,
      details: `تأكيد استلام العينة للحالة "${updated.patientName}" (${updated.caseNumber})`,
      status: "success",
    });

    revalidatePath("/blood-bank");
    return { success: true, data: updated };
  } catch (error: any) {
    console.error("Error confirming patient case sample:", error);
    return { success: false, error: "تعذر تأكيد استلام العينة" };
  }
}

// 3. جلب جميع الحالات المسجلة
export async function getPatientCases(status?: string) {
  try {
    await ensureBloodBankTables();
    const where: any = {};
    if (status && status !== "ALL") {
      where.status = status;
    }
    const cases = await prisma.bloodPatientCase.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: cases };
  } catch (error: any) {
    console.error("Error fetching patient cases:", error);
    return { success: false, data: [] };
  }
}

// 4. تحديث حالة الطلب
export async function updatePatientCaseStatus(
  id: number,
  status: "PENDING" | "IN_PROGRESS" | "READY_FOR_ISSUE" | "COMPLETED" | "CANCELLED",
  assignedBags?: string
) {
  try {
    const updated = await prisma.bloodPatientCase.update({
      where: { id },
      data: {
        status,
        ...(assignedBags && { assignedBags }),
      },
    });
    await logBloodBankActivity({
      module: "الاستقبال",
      action: `تحديث حالة طلب دم (${updated.caseNumber})`,
      details: `المريض "${updated.patientName}" | الحالة الجديدة: ${status}${assignedBags ? ` | الأكياس: ${assignedBags}` : ""}`,
      status: status === "CANCELLED" ? "warning" : "info",
    });
    revalidatePath("/blood-bank");
    return { success: true, data: updated };
  } catch (error: any) {
    console.error("Error updating patient case status:", error);
    return { success: false, error: "تعذر تحديث حالة الطلب" };
  }
}

// 4.1 تعديل بيانات حالة مريض مسجلة بالكامل
export async function updatePatientCase(id: number, data: {
  patientName: string;
  medicalRecordNo?: string;
  nationalId?: string;
  phone?: string;
  bloodGroup?: string;
  requestedComponent: string;
  requestedUnits?: number;
  hospitalLocation?: string;
  doctorName?: string;
  financialAction?: string;
  priority?: string;
  status?: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  notes?: string;
}) {
  try {
    const updated = await prisma.bloodPatientCase.update({
      where: { id },
      data: {
        patientName: data.patientName.trim(),
        medicalRecordNo: data.medicalRecordNo?.trim() || null,
        nationalId: data.nationalId?.trim() || null,
        phone: data.phone?.trim() || null,
        bloodGroup: data.bloodGroup || null,
        requestedComponent: data.requestedComponent,
        requestedUnits: Number(data.requestedUnits) || 1,
        hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي / الطوارئ",
        doctorName: data.doctorName?.trim() || null,
        financialAction: data.financialAction || "CASH",
        priority: data.priority || "NORMAL",
        ...(data.status && { status: data.status }),
        notes: data.notes?.trim() || null,
      },
    });
    await logBloodBankActivity({
      module: "الاستقبال",
      action: `تعديل بيانات طلب مريض (${updated.caseNumber})`,
      details: `تحديث بيانات المريض "${updated.patientName}" | الفصيلة: ${updated.bloodGroup || "—"} | المشتق: ${updated.requestedComponent}`,
      status: "info",
    });
    revalidatePath("/blood-bank");
    return { success: true, data: updated };
  } catch (error: any) {
    console.error("Error updating patient case:", error);
    return { success: false, error: error?.message || "تعذر تعديل بيانات الحالة" };
  }
}

// 4.2 حذف حالة مريض مسجلة
export async function deletePatientCase(id: number) {
  try {
    const deleted = await prisma.bloodPatientCase.delete({
      where: { id },
    });
    await logBloodBankActivity({
      module: "الاستقبال",
      action: `حذف طلب مريض (${deleted.caseNumber})`,
      details: `تم حذف طلب المريض "${deleted.patientName}" (${deleted.caseNumber}) نهائياً`,
      status: "warning",
    });
    revalidatePath("/blood-bank");
    return { success: true, message: "تم حذف الحالة بنجاح" };
  } catch (error: any) {
    console.error("Error deleting patient case:", error);
    return { success: false, error: error?.message || "تعذر حذف الحالة" };
  }
}

// 4.3 إدارة مراحل حجز كيس الدم للتوافق (Reserve Lifecycle: تحضير -> توافق -> إفراج)
export async function reserveUnitForPatientCase(data: {
  caseId: number;
  unitId: number;
  stage: "RESERVE_PREPARE" | "RESERVE_COMPATIBLE" | "RELEASE";
  testedBy?: string;
  notes?: string;
}) {
  try {
    const patientCase = await prisma.bloodPatientCase.findUnique({ where: { id: data.caseId } });
    if (!patientCase) return { success: false, error: "حالة المريض غير موجودة" };

    const unit = await prisma.bloodUnit.findUnique({ where: { id: data.unitId } });
    if (!unit) return { success: false, error: "كيس الدم غير موجود" };

    if (data.stage === "RESERVE_PREPARE") {
      // مرحلة 1: حجز الكيس مبدئياً للتحضير والتوافق المجهري
      await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          status: "RESERVED",
          notes: `محجوز قيد التوافق للحالة: ${patientCase.patientName} (${patientCase.caseNumber})`,
        },
      });

      await prisma.bloodPatientCase.update({
        where: { id: patientCase.id },
        data: {
          status: "IN_PROGRESS",
          assignedBags: unit.bagNumber,
        },
      });

      await logBloodBankActivity({
        module: "التوافق",
        action: `حجز كيس مبدئي للتوافق (#${unit.bagNumber})`,
        details: `حجز كيس #${unit.bagNumber} (${unit.bloodGroup}) للتحضير للمريض "${patientCase.patientName}" (${patientCase.caseNumber})`,
        actorFallback: data.testedBy,
        status: "info",
      });

      revalidatePath("/blood-bank");
      return {
        success: true,
        message: `تم حجز الكيس (#${unit.bagNumber}) بنجاح في مرحلة التحضير للتوافق (Reserve) للمريض ${patientCase.patientName}.`,
      };
    } else if (data.stage === "RESERVE_COMPATIBLE") {
      // مرحلة 2: تأكيد واكتمال التوافق المجهري (الكيس متوافق ومحجوز نهائياً للتسليم)
      const realTester = await getCurrentActorName(data.testedBy);
      let xm: any = null;
      try {
        const existingXm = await prisma.bloodCrossMatch.findFirst({
          where: { unitId: unit.id, patientName: patientCase.patientName },
        });

        if (existingXm) {
          xm = await prisma.bloodCrossMatch.update({
            where: { id: existingXm.id },
            data: {
              crossMatchResult: "COMPATIBLE",
              testedBy: realTester,
              notes: data.notes || "توافق مجهري سليم ومطابق - الكيس معتمد ومحجوز وجاهز للتسليم",
            },
          });
        } else {
          const testNum = await generateUniqueCrossMatchNumber();
          xm = await prisma.bloodCrossMatch.create({
            data: {
              testNumber: testNum,
              unitId: unit.id,
              bagNumber: unit.bagNumber,
              bloodGroup: unit.bloodGroup,
              patientName: patientCase.patientName,
              medicalRecordNo: patientCase.medicalRecordNo,
              patientBloodGroup: patientCase.bloodGroup,
              hospitalLocation: patientCase.hospitalLocation,
              doctorName: patientCase.doctorName,
              crossMatchResult: "COMPATIBLE",
              testedBy: realTester,
              notes: data.notes || "توافق مجهري سليم ومطابق - الكيس معتمد ومحجوز وجاهز للتسليم",
            },
          });
        }
      } catch (err: any) {
        console.warn("CrossMatch record notice in reserveUnitForPatientCase:", err);
      }

      const updatedUnit = await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          status: "RESERVED",
          notes: `متوافق ومحجوز نهائياً للحالة: ${patientCase.patientName} (${patientCase.caseNumber})`,
        },
      });

      const existingBags = (patientCase.assignedBags || "")
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean);
      const mergedBags = Array.from(new Set([...existingBags, unit.bagNumber])).join(", ");

      await prisma.bloodPatientCase.update({
        where: { id: patientCase.id },
        data: {
          status: "READY_FOR_ISSUE",
          assignedBags: mergedBags,
        },
      });

      await logBloodBankActivity({
        module: "التوافق",
        action: `تأكيد التوافق المجهري (#${unit.bagNumber})`,
        details: `كيس #${unit.bagNumber} (${unit.bloodGroup}) متوافق ومحجوز نهائياً للمريض "${patientCase.patientName}" (${patientCase.caseNumber})`,
        actorFallback: realTester,
        status: "success",
        dedupeId: xm?.id ? `bb-xm-${xm.id}` : undefined,
      });

      revalidatePath("/blood-bank");
      return {
        success: true,
        data: xm,
        unit: updatedUnit,
        message: `تم تأكيد التوافق بنجاح! الكيس (#${unit.bagNumber}) متوافق ومحجوز للمريض ${patientCase.patientName} وجاهز للصرف والتسليم.`,
      };
    } else if (data.stage === "RELEASE") {
      // فك الحجز وإعادة الكيس للرصيد المتاح
      await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          status: "AVAILABLE",
          notes: "",
        },
      });

      await prisma.bloodPatientCase.update({
        where: { id: patientCase.id },
        data: {
          status: "PENDING",
          assignedBags: null,
        },
      });

      await logBloodBankActivity({
        module: "التوافق",
        action: `فك حجز كيس دم (#${unit.bagNumber})`,
        details: `إلغاء حجز الكيس #${unit.bagNumber} عن المريض "${patientCase.patientName}" وإعادته للرصيد المتاح`,
        status: "warning",
      });

      revalidatePath("/blood-bank");
      return {
        success: true,
        message: `تم إلغاء حجز الكيس (#${unit.bagNumber}) وإعادته للرصيد المتاح.`,
      };
    }

    return { success: false, error: "مرحلة حجز غير معروفة" };
  } catch (error: any) {
    console.error("Error in reserveUnitForPatientCase:", error);
    return { success: false, error: error?.message || "تعذر معالجة حجز الكيس" };
  }
}

// 4.4 فك حجز كيس الدم مباشرة وإعادته للرصيد المتاح (Unreserve)
export async function unreserveBloodUnit(unitId: number): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id: unitId } });
    if (!unit) {
      return { success: false, error: "كيس الدم غير موجود" };
    }

    await prisma.bloodUnit.update({
      where: { id: unitId },
      data: {
        status: "AVAILABLE",
        notes: "",
      },
    });

    // تحرير أي حالة مريض مسند لها هذا الكيس وإعادتها لحالة PENDING
    try {
      const cases = await prisma.bloodPatientCase.findMany({
        where: { assignedBags: { contains: unit.bagNumber }, status: { not: "COMPLETED" } },
      });
      for (const c of cases) {
        const remainingBags = (c.assignedBags || "")
          .split(",")
          .map((b) => b.trim())
          .filter((b) => b !== unit.bagNumber)
          .join(", ");
        await prisma.bloodPatientCase.update({
          where: { id: c.id },
          data: {
            assignedBags: remainingBags || null,
            status: remainingBags ? "IN_PROGRESS" : "PENDING",
          },
        });
      }
    } catch (e) {
      console.warn("Unreserve case unlinking notice:", e);
    }

    await logBloodBankActivity({
      module: "التوافق",
      action: `فك حجز كيس دم (#${unit.bagNumber})`,
      details: `إلغاء حجز الكيس #${unit.bagNumber} (${unit.bloodGroup}) وإعادته للرصيد المتاح`,
      status: "warning",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      message: `تم إلغاء حجز الكيس (#${unit.bagNumber}) بنجاح وإعادته متاحاً بالثلاجات.`,
    };
  } catch (error: any) {
    console.error("Error in unreserveBloodUnit:", error);
    return { success: false, error: error?.message || "تعذر فك حجز الكيس" };
  }
}

// 5. تسجيل عملية إعدام طبية موثقة بالقسم والسبب (Disposal - Section 7)
export async function recordDepartmentBloodDisposal(data: {
  unitId: number;
  department: "DONATION" | "COMPONENTS" | "ISSUE";
  reason: string;
  disposedBy?: string;
  notes?: string;
}) {
  try {
    const targetId = Number(data.unitId);
    let unit = !isNaN(targetId) && targetId > 0
      ? await prisma.bloodUnit.findUnique({ where: { id: targetId } })
      : null;

    if (!unit && data.unitId) {
      unit = await prisma.bloodUnit.findFirst({
        where: {
          OR: [
            { bagNumber: String(data.unitId) },
            { bagNumber: String(data.unitId).replace(/^#/, "") },
          ],
        },
      });
    }

    if (!unit) return { success: false, error: "كيس الدم المطلوب غير موجود في قاعدة البيانات (يرجى تحديث الصفحة)" };
    if (unit.status === "ISSUED") return { success: false, error: "لا يمكن إعدام كيس تم صرفه للمريض مسبقاً" };
    if (unit.status === "DISCARDED") return { success: false, error: "كيس الدم تم إعدامه بالفعل وتوثيقه بسجل الإعدامات" };

    const deptArabic =
      data.department === "DONATION"
        ? "قسم التبرع"
        : data.department === "COMPONENTS"
          ? "قسم المشتقات"
          : "قسم الصرف";

    // فك الحجز عن حالات المرضى إن كان الكيس محجوزاً
    try {
      const reservedCases = await prisma.bloodPatientCase.findMany({
        where: { assignedBags: { contains: unit.bagNumber } },
      });
      for (const c of reservedCases) {
        const remainingBags = (c.assignedBags || "")
          .split(",")
          .map((b) => b.trim())
          .filter((b) => b && b !== unit.bagNumber && b !== `#${unit.bagNumber}`)
          .join(", ");
        await prisma.bloodPatientCase.update({
          where: { id: c.id },
          data: {
            assignedBags: remainingBags || null,
            status: remainingBags ? c.status : "PENDING",
          },
        });
      }
    } catch (e) {
      console.warn("Notice: could not unreserve patient case:", e);
    }

    const donationDate = unit.donationDate
      ? new Date(unit.donationDate)
      : unit.receivedDate
        ? new Date(unit.receivedDate)
        : null;
    const expiryDate = unit.expiryDate ? new Date(unit.expiryDate) : null;

    const realDisposer = await getCurrentActorName(data.disposedBy);
    const note = `[إعدام طبي - ${deptArabic}] السبب: ${data.reason} (بواسطة: ${realDisposer})`;

    // ضمان وجود الأعمدة على نفس اتصال قاعدة البيانات الحي
    try {
      await prisma.$executeRawUnsafe('ALTER TABLE BloodDisposalLog ADD COLUMN lotNumber TEXT;').catch(() => { });
      await prisma.$executeRawUnsafe('ALTER TABLE BloodDisposalLog ADD COLUMN donationDate DATETIME;').catch(() => { });
      await prisma.$executeRawUnsafe('ALTER TABLE BloodDisposalLog ADD COLUMN expiryDate DATETIME;').catch(() => { });
    } catch { }

    // تسجيل محضر الإعدام وتحديث حالة الكيس في معاملة موحدة
    let log: any = null;
    try {
      const [txLog] = await prisma.$transaction([
        prisma.bloodDisposalLog.create({
          data: {
            bagNumber: unit.bagNumber,
            lotNumber: unit.lotNumber || unit.lineNo || "—",
            component: unit.component,
            bloodGroup: unit.bloodGroup,
            donationDate,
            expiryDate,
            department: data.department || "ISSUE",
            reason: data.reason || "منتهي الصلاحية",
            disposedBy: realDisposer,
            notes: (data.notes || unit.notes || "")?.toString().trim() || null,
          },
        }),
        prisma.bloodUnit.update({
          where: { id: unit.id },
          data: {
            status: "DISCARDED",
            notes: unit.notes ? `${unit.notes} | ${note}` : note,
          },
        }),
      ]);
      log = txLog;
    } catch (txErr: any) {
      console.warn("Disposal standard insert failed, executing resilient raw SQL fallback:", txErr?.message);
      // إدراج مباشر بـ Raw SQL للأعمدة الأساسية فقط لتفادي أي قيود حقول في المحرك
      try {
        await prisma.$executeRawUnsafe(
          `INSERT INTO BloodDisposalLog (bagNumber, component, bloodGroup, department, reason, disposedBy, notes, disposalDate, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          unit.bagNumber,
          unit.component,
          unit.bloodGroup,
          data.department || "ISSUE",
          data.reason || "منتهي الصلاحية",
          data.disposedBy || "المختبر",
          (data.notes || unit.notes || "")?.toString().trim() || null
        );

        await prisma.bloodUnit.update({
          where: { id: unit.id },
          data: {
            status: "DISCARDED",
            notes: unit.notes ? `${unit.notes} | ${note}` : note,
          },
        });

        log = {
          bagNumber: unit.bagNumber,
          lotNumber: unit.lotNumber || unit.lineNo || "—",
          component: unit.component,
          bloodGroup: unit.bloodGroup,
          department: data.department || "ISSUE",
          reason: data.reason || "منتهي الصلاحية",
          disposedBy: data.disposedBy || "المختبر",
          disposalDate: new Date(),
        };
      } catch (rawErr: any) {
        console.error("Raw SQL fallback also failed:", rawErr);
        throw txErr;
      }
    }

    await logBloodBankActivity({
      module: "الإتلاف والأمان الطبي",
      action: `إعدام وإسقاط كيس دم (#${unit.bagNumber})`,
      details: `إتلاف الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component}) | القسم: ${deptArabic} | السبب: "${data.reason || "منتهي الصلاحية"}"`,
      actorFallback: realDisposer,
      status: "warning",
      dedupeId: log?.id ? `bb-disp-${log.id}` : undefined,
    });

    try {
      revalidatePath("/blood-bank");
    } catch (e) { }

    return { success: true, data: log };
  } catch (error: any) {
    console.error("Error recording department disposal:", error);
    return { success: false, error: error?.message ? `تعذر تسجيل حركة الإعدام الطبي: ${error.message}` : "تعذر تسجيل حركة الإعدام الطبي" };
  }
}

// 6. جلب سجلات الإعدام الطبي مع إثراء البيانات من جدول أكياس الدم لضمان عدم وجود حقول فارغة
export async function getBloodDisposalLogs() {
  try {
    const logs = await prisma.bloodDisposalLog.findMany({
      orderBy: { disposalDate: "desc" },
    });

    // إثراء السجلات تلقائياً بأرقام اللي وتواريخ التبرع والصلاحية من BloodUnit
    const bagNumbers = logs.map((l) => l.bagNumber);
    const cleanBags = bagNumbers.map((b) => b.replace(/^#/, "").trim());
    const units = await prisma.bloodUnit.findMany({
      where: {
        OR: [
          { bagNumber: { in: bagNumbers } },
          { bagNumber: { in: cleanBags } },
        ],
      },
      select: {
        bagNumber: true,
        lotNumber: true,
        lineNo: true,
        donationDate: true,
        receivedDate: true,
        expiryDate: true,
      },
    });

    const unitsMap = new Map<string, typeof units[0]>();
    for (const u of units) {
      unitsMap.set(u.bagNumber, u);
      unitsMap.set(u.bagNumber.replace(/^#/, "").trim(), u);
    }

    const enriched = logs.map((log) => {
      const u = unitsMap.get(log.bagNumber) || unitsMap.get(log.bagNumber.replace(/^#/, "").trim());
      return {
        ...log,
        lotNumber: log.lotNumber || u?.lotNumber || u?.lineNo || "—",
        lineNo: u?.lineNo || log.lotNumber || "—",
        donationDate: log.donationDate || u?.donationDate || u?.receivedDate || null,
        expiryDate: log.expiryDate || u?.expiryDate || null,
      };
    });

    return { success: true, data: enriched };
  } catch (error: any) {
    console.error("Error fetching disposal logs:", error);
    return { success: false, data: [] };
  }
}

// 7. الصرف المباشر للبلازما والصفائح الدموية بدون توافق (Direct Issue - Section 2.2 & 2.3)
export async function syncPatientCaseDispenseProgress(params: {
  caseId?: number;
  bagNumber: string;
}) {
  const { caseId, bagNumber } = params;
  const targetCase = caseId
    ? await prisma.bloodPatientCase.findUnique({ where: { id: caseId } })
    : await prisma.bloodPatientCase.findFirst({
        where: {
          status: { not: "COMPLETED" },
          OR: [
            { assignedBags: bagNumber },
            { assignedBags: { contains: bagNumber } },
          ],
        },
        orderBy: { updatedAt: "desc" },
      });

  if (!targetCase || targetCase.status === "COMPLETED") return;

  const existingBags = (targetCase.assignedBags || "")
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean);
  const mergedBagsList = Array.from(new Set([...existingBags, bagNumber]));

  // عدّ الأكياس التي تم صرفها فعلياً من قائمة الأكياس المرتبطة بالحالة
  const issuedCount = await prisma.bloodUnit.count({
    where: {
      bagNumber: { in: mergedBagsList },
      status: "ISSUED",
    },
  });

  const requiredUnits = Math.max(1, Number(targetCase.requestedUnits || 1));
  const isFullyDispensed = issuedCount >= requiredUnits;

  await prisma.bloodPatientCase.update({
    where: { id: targetCase.id },
    data: {
      assignedBags: mergedBagsList.join(", "),
      status: isFullyDispensed
        ? "COMPLETED"
        : targetCase.status === "PENDING"
        ? "PENDING"
        : "READY_FOR_ISSUE",
    },
  });
}

export async function issueDirectBloodComponent(data: {
  unitId: number;
  caseId?: number;
  patientName: string;
  medicalRecordNo?: string;
  patientAge?: number;
  patientGender?: string;
  patientBloodGroup?: string;
  hospitalLocation?: string;
  doctorName?: string;
  financialAction: string;
  price?: number;
  issuedBy?: string;
  notes?: string;
}) {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id: data.unitId } });
    if (!unit) return { success: false, error: "كيس المشتق غير موجود" };
    if (unit.status !== "AVAILABLE" && unit.status !== "RESERVED" && unit.status !== "COMPATIBLE") return { success: false, error: "هذا الكيس غير متاح للصرف حالياً" };
    if (unit.expiryDate && new Date(unit.expiryDate) < new Date()) return { success: false, error: "⛔ تم حظر الصرف: كيس المشتق منتهي الصلاحية طبياً وممنوع نقله لأي مريض. يرجى تكهينه وإعدامه." };

    const issuanceNumber = await generateUniqueIssuanceNumber();
    const realIssuer = await getCurrentActorName(data.issuedBy);

    const issuance = await prisma.bloodIssuance.create({
      data: {
        issuanceNumber,
        unitId: data.unitId,
        patientName: data.patientName.trim(),
        medicalRecordNo: data.medicalRecordNo?.trim() || null,
        patientAge: data.patientAge || null,
        patientGender: data.patientGender || "MALE",
        patientBloodGroup: data.patientBloodGroup || unit.bloodGroup,
        hospitalLocation: data.hospitalLocation?.trim() || "القسم الداخلي",
        doctorName: data.doctorName?.trim() || null,
        financialAction: data.financialAction || "CASH",
        price: data.price || 0,
        crossMatchResult: "DIRECT_ISSUE", // صرف مباشر بدون توافق
        issuedBy: realIssuer,
        notes: data.notes?.trim() || `صرف مباشر لمشتق ${unit.component} بدون توافق`,
      },
    });

    await prisma.bloodUnit.update({
      where: { id: data.unitId },
      data: { status: "ISSUED" },
    });

    if (data.caseId) {
      await syncPatientCaseDispenseProgress({
        caseId: data.caseId,
        bagNumber: unit.bagNumber,
      });
    }

    await logBloodBankActivity({
      module: "صرف الدم",
      action: `صرف مباشر لمشتق (#${unit.bagNumber})`,
      details: `صرف مباشر للكيس #${unit.bagNumber} (${unit.component} - ${unit.bloodGroup}) للمريض "${data.patientName.trim()}" | إيصال: ${issuanceNumber}`,
      actorFallback: realIssuer,
      status: "success",
      dedupeId: `bb-iss-${issuance.id}`,
    });

    revalidatePath("/blood-bank");
    return { success: true, data: issuance };
  } catch (error: any) {
    console.error("Error issuing direct blood component:", error);
    return { success: false, error: "تعذر إتمام عملية الصرف المباشر" };
  }
}

// ========================================================
// 12. إدارة وتوثيق نتائج الفحوصات الفيروسية والسيرولوجي
// ========================================================
export async function getSerologyTestsList() {
  try {
    await ensureBloodBankTables();
    const tests = await prisma.bloodSerologyTest.findMany({
      orderBy: { testDate: "desc" },
    });
    return { success: true, data: tests };
  } catch (error: any) {
    console.error("Error fetching serology tests:", error);
    return { success: false, data: [] };
  }
}

export async function receiveSerologySample(bagNumber: string, receivedBy?: string) {
  try {
    await ensureBloodBankTables();
    const baseBag = bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();
    const existing = await prisma.bloodSerologyTest.findFirst({
      where: { OR: [{ bagNumber }, { bagNumber: baseBag }] },
    });

    const now = new Date();
    const receiver = await getCurrentActorName(receivedBy);

    let record;
    if (existing) {
      record = await prisma.bloodSerologyTest.update({
        where: { id: existing.id },
        data: {
          sampleReceived: true,
          sampleReceivedAt: now,
          sampleReceivedBy: receiver,
        },
      });
    } else {
      record = await prisma.bloodSerologyTest.create({
        data: {
          bagNumber: baseBag,
          barcode: `*SER-${baseBag}*`,
          hiv: "NEGATIVE",
          hcv: "NEGATIVE",
          hbsAg: "NEGATIVE",
          syphilis: "NEGATIVE",
          resultStatus: "PENDING",
          sampleReceived: true,
          sampleReceivedAt: now,
          sampleReceivedBy: receiver,
          serologyBloodGroup: null,
          notes: "تم استلام عينات السيرولوجي من قسم التبرع",
        },
      });
    }

    await logBloodBankActivity({
      module: "السيرولوجي",
      action: `استلام عينات السيرولوجي (#${baseBag})`,
      details: `تأكيد استلام أنبوبتي السيرولوجي للكيس #${baseBag}`,
      actorFallback: receiver,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: record,
      message: `تم استلام عينات السيرولوجي للكيس (${baseBag}) بنجاح.`,
    };
  } catch (error: any) {
    console.error("Error receiving serology sample:", error);
    return { success: false, error: "تعذر تأكيد استلام عينة السيرولوجي" };
  }
}

export async function undoReceiveSerologySample(bagNumber: string) {
  try {
    await ensureBloodBankTables();
    const baseBag = bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)\d*(-\d+)?)+$/gi, "").trim();
    const existing = await prisma.bloodSerologyTest.findFirst({
      where: { OR: [{ bagNumber }, { bagNumber: baseBag }] },
    });

    if (!existing || existing.sampleReceived === false) {
      return { success: false, error: "العينة لم تُستلم بعد." };
    }

    const activeIssuedOrReady = await prisma.bloodUnit.findFirst({
      where: {
        OR: [{ bagNumber }, { bagNumber: baseBag }, { bagNumber: { startsWith: `${baseBag}-` } }],
        status: { in: ["READY_FOR_ISSUING", "AVAILABLE", "RESERVED", "ISSUED"] },
      },
    });
    if (activeIssuedOrReady) {
      return {
        success: false,
        error: `لا يمكن التراجع عن استلام العينة (#${baseBag}) بعد اعتمادها في قسم المشتقات أو دخولها الصرف.`,
      };
    }

    const updated = await prisma.bloodSerologyTest.update({
      where: { id: existing.id },
      data: {
        sampleReceived: false,
        sampleReceivedAt: null,
        sampleReceivedBy: null,
        resultStatus: "PENDING",
        notes: "تم التراجع عن استلام العينة وإعادتها لبانتظار الاستلام",
      },
    });

    await logBloodBankActivity({
      module: "السيرولوجي",
      action: `تراجع عن استلام عينة السيرولوجي (#${baseBag})`,
      details: `إرجاع عينة الكيس #${baseBag} لحالة بانتظار الاستلام`,
      status: "warning",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: updated,
      message: `↩️ تم التراجع عن استلام عينة الكيس (${baseBag}) وإعادتها إلى حالة بانتظار الاستلام.`,
    };
  } catch (error: any) {
    console.error("Error undoing serology sample receipt:", error);
    return { success: false, error: "تعذر التراجع عن استلام العينة" };
  }
}

export async function saveSerologyTestResult(data: {
  bagNumber: string;
  barcode?: string;
  hiv: "NEGATIVE" | "POSITIVE";
  hcv: "NEGATIVE" | "POSITIVE";
  hbsAg: "NEGATIVE" | "POSITIVE";
  syphilis: "NEGATIVE" | "POSITIVE";
  serologyBloodGroup?: string;
  testedBy?: string;
  notes?: string;
}) {
  try {
    await ensureBloodBankTables();
    const isPassed =
      data.hiv === "NEGATIVE" &&
      data.hcv === "NEGATIVE" &&
      data.hbsAg === "NEGATIVE" &&
      data.syphilis === "NEGATIVE";
    const resultStatus = isPassed ? "PASSED" : "FAILED";
    const baseBag = data.bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();

    // 1. Check if test record exists (by exact bagNumber or baseBag)
    const existing = await prisma.bloodSerologyTest.findFirst({
      where: { OR: [{ bagNumber: data.bagNumber }, { bagNumber: baseBag }] },
    });

    const now = new Date();
    const serBg = data.serologyBloodGroup?.trim() || existing?.serologyBloodGroup || null;
    const realTester = await getCurrentActorName(data.testedBy);

    let testRecord;
    if (existing) {
      testRecord = await prisma.bloodSerologyTest.update({
        where: { id: existing.id },
        data: {
          hiv: data.hiv,
          hcv: data.hcv,
          hbsAg: data.hbsAg,
          syphilis: data.syphilis,
          resultStatus,
          sampleReceived: true,
          sampleReceivedAt: existing.sampleReceivedAt || now,
          sampleReceivedBy: existing.sampleReceivedBy || realTester,
          serologyBloodGroup: serBg,
          testedBy: realTester,
          testDate: now,
          notes: data.notes || (isPassed ? "تم توثيق الفحص: الكيس سليم وخالٍ من الفيروسات" : "تم توثيق الفحص: إيجابي وملوث فيروسياً"),
        },
      });
    } else {
      testRecord = await prisma.bloodSerologyTest.create({
        data: {
          bagNumber: baseBag,
          barcode: data.barcode || `*SER-${baseBag}*`,
          hiv: data.hiv,
          hcv: data.hcv,
          hbsAg: data.hbsAg,
          syphilis: data.syphilis,
          resultStatus,
          sampleReceived: true,
          sampleReceivedAt: now,
          sampleReceivedBy: realTester,
          serologyBloodGroup: serBg,
          testedBy: realTester,
          testDate: now,
          notes: data.notes || (isPassed ? "تم توثيق الفحص: الكيس سليم وخالٍ من الفيروسات" : "تم توثيق الفحص: إيجابي وملوث فيروسياً"),
        },
      });
    }

    // 2. تحديث حالة الكيس ومشتقاته في المخزون
    const relatedUnits = await prisma.bloodUnit.findMany({
      where: {
        OR: [
          { bagNumber: data.bagNumber },
          { bagNumber: baseBag },
          { bagNumber: { startsWith: `${baseBag}-` } },
        ],
      },
    });

    for (const unit of relatedUnits) {
      if (unit.status === "ISSUED" || unit.status === "DISCARDED") continue;
      if (!isPassed) {
        // عزل فوري ومنع الصرف لجميع مشتقات الكيس
        await prisma.bloodUnit.update({
          where: { id: unit.id },
          data: {
            status: "QUARANTINED",
            notes: (unit.notes || "").replace(/\[عزل فيروسي.*?\]/g, "").trim() +
              ` [عزل فيروسي: فحص إيجابي (${[
                data.hiv === "POSITIVE" ? "HIV" : "",
                data.hcv === "POSITIVE" ? "HCV" : "",
                data.hbsAg === "POSITIVE" ? "HBsAg" : "",
                data.syphilis === "POSITIVE" ? "Syphilis" : "",
              ].filter(Boolean).join(", ")})]`,
          },
        });
      } else if (unit.status === "QUARANTINED" && unit.notes?.includes("عزل فيروسي")) {
        // إذا كان معزولاً بسبب الفيروسات وأصبح سليماً: المشتقات المفصولة من التبرع تعود لـ PENDING_SEROLOGY للمطابقة المزدوجة
        const restoredStatus = unit.sourceType === "DONOR" ? "PENDING_SEROLOGY" : "AVAILABLE";
        await prisma.bloodUnit.update({
          where: { id: unit.id },
          data: {
            status: restoredStatus,
            notes: (unit.notes || "").replace(/\[عزل فيروسي.*?\]/g, "").trim() + " [سليم ومعتمد فيروسياً]",
          },
        });
      }
    }

    await logBloodBankActivity({
      module: "الفحوصات المعملية",
      action: isPassed ? `اعتماد فحص السيرولوجي (#${baseBag})` : `تسجيل نتيجة سيرولوجي إيجابية (#${baseBag})`,
      details: `فحص الفيروسات (HIV: ${data.hiv} | HBV: ${data.hbsAg} | HCV: ${data.hcv} | Syphilis: ${data.syphilis})${serBg ? ` | الفصيلة: ${serBg}` : ""} — ${isPassed ? "سليم ✓" : "إيجابي ⚠️"}`,
      actorFallback: realTester,
      status: isPassed ? "success" : "error",
      dedupeId: `bb-sero-${testRecord.id}`,
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: testRecord,
      isPassed,
      message: isPassed
        ? "✅ تم توثيق نتائج السيرولوجي (سليم) وإرسال النتيجة لقسم المشتقات للمطابقة المزدوجة."
        : "⚠️ تم توثيق نتيجة إيجابية: تم عزل الكيس ومشتقاته تلقائياً ومنع صرفها!",
    };
  } catch (error: any) {
    console.error("Error saving serology test:", error);
    return { success: false, error: "تعذر حفظ وتوثيق نتائج الفحص الفيروسي" };
  }
}

export async function confirmComponentsForIssuing(unitIds: number[], chemistName?: string) {
  try {
    await ensureBloodBankTables();
    if (!unitIds || unitIds.length === 0) {
      return { success: false, error: "يرجى تحديد كيس واحد على الأقل للاعتماد." };
    }

    const units = await prisma.bloodUnit.findMany({
      where: { id: { in: unitIds } },
    });

    if (units.length === 0) {
      return { success: false, error: "لم يتم العثور على المشتقات المطلوبة." };
    }

    const realChemist = await getCurrentActorName(chemistName);
    const confirmedIds: number[] = [];
    for (const unit of units) {
      if (unit.status === "DISCARDED" || unit.status === "ISSUED") continue;
      const baseBag = unit.bagNumber.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();
      const serology = await prisma.bloodSerologyTest.findFirst({
        where: { OR: [{ bagNumber: unit.bagNumber }, { bagNumber: baseBag }] },
        orderBy: { testDate: "desc" },
      });

      if (!serology || serology.sampleReceived === false || serology.resultStatus === "PENDING") {
        return {
          success: false,
          error: `لا يمكن اعتماد الكيس (#${unit.bagNumber}): نتائج السيرولوجي لم تكتمل أو العينة لم تُستلم بعد في معمل السيرولوجي.`,
        };
      }

      if (serology.resultStatus === "FAILED" || serology.hiv === "POSITIVE" || serology.hcv === "POSITIVE" || serology.hbsAg === "POSITIVE" || serology.syphilis === "POSITIVE") {
        return {
          success: false,
          error: `⛔ خطر فيروسي على الكيس (#${unit.bagNumber}): نتيجة السيرولوجي إيجابية — يجب إعدام الكيس فوراً!`,
        };
      }

      if (serology.serologyBloodGroup && serology.serologyBloodGroup !== "PENDING" && serology.serologyBloodGroup !== unit.bloodGroup) {
        return {
          success: false,
          error: `⚠️ تعارض فصيلة الدم (Double Check Mismatch) للكيس (#${unit.bagNumber}): فصيلة المشتقات (${unit.bloodGroup}) لا تطابق فصيلة السيرولوجي (${serology.serologyBloodGroup})!`,
        };
      }

      await prisma.bloodUnit.update({
        where: { id: unit.id },
        data: {
          status: "READY_FOR_ISSUING",
          notes: (unit.notes || "").replace(/\[معتمد من المشتقات.*?\]/g, "").trim() +
            ` [معتمد من المشتقات وجاهز للاستلام بالصرف بواسطة: ${realChemist}]`,
        },
      });
      confirmedIds.push(unit.id);
    }

    await logBloodBankActivity({
      module: "المشتقات",
      action: `اعتماد وتسليم ${confirmedIds.length} مشتق لقسم الصرف`,
      details: `الأكياس المعتمدة للتسليم: ${units.filter((u) => confirmedIds.includes(u.id)).map((u) => `#${u.bagNumber} (${u.component})`).join("، ")}`,
      actorFallback: realChemist,
      status: "success",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      count: confirmedIds.length,
      message: `✅ تم التحقق المزدوج (Double Check) واعتماد ${confirmedIds.length} كيس/مشتق وإرسالها لقسم الصرف للاستلام في الرصيد الحي.`,
    };
  } catch (error: any) {
    console.error("Error in confirmComponentsForIssuing:", error);
    return { success: false, error: error.message || "تعذر اعتماد المشتقات للتسليم." };
  }
}

export async function receiveUnitIntoIssuingStock(unitId: number, receivedBy?: string) {
  try {
    await ensureBloodBankTables();
    const unit = await prisma.bloodUnit.findUnique({ where: { id: unitId } });
    if (!unit) {
      return { success: false, error: "كيس الدم غير موجود." };
    }
    if (unit.status !== "READY_FOR_ISSUING") {
      return { success: false, error: `لا يمكن استلام الكيس (#${unit.bagNumber}) لأن حالته الحالية هي (${unit.status}) وليس معتمداً من المشتقات.` };
    }

    const receiver = await getCurrentActorName(receivedBy);
    const nowStr = new Date().toLocaleString("ar-EG");

    const updated = await prisma.bloodUnit.update({
      where: { id: unit.id },
      data: {
        status: "AVAILABLE",
        notes: (unit.notes || "").trim() + ` [تم الاستلام بالصرف والرصيد الحي بواسطة: ${receiver} في ${nowStr}]`,
      },
    });

    await logBloodBankActivity({
      module: "صرف الدم",
      action: `استلام كيس في الرصيد الحي (#${unit.bagNumber})`,
      details: `استلام الكيس #${unit.bagNumber} (${unit.bloodGroup} - ${unit.component}) داخل ثلاجة الصرف`,
      actorFallback: receiver,
      status: "success",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: updated,
      message: `✅ تم استلام الكيس (#${unit.bagNumber}) في قسم الصرف ودخوله الرصيد الحي بنجاح.`,
    };
  } catch (error: any) {
    console.error("Error in receiveUnitIntoIssuingStock:", error);
    return { success: false, error: error.message || "تعذر استلام الكيس في الرصيد الحي." };
  }
}

// ==============================================================================
// 8. سجل وإدارة تحاليل بنك الدم والمناعة (Blood Group ABO & Rh, Comb's Direct & Indirect)
// ==============================================================================

export async function generateUniqueLabTestNumber(): Promise<string> {
  const year = new Date().getFullYear();
  // استخدام findFirst orderBy بدلاً من count() لتجنب race condition
  const lastRecord = await prisma.bloodLabTest.findFirst({
    where: { testNumber: { startsWith: `LAB-${year}-` } },
    orderBy: { id: "desc" },
  });
  let nextSeq = 1;
  if (lastRecord?.testNumber) {
    const match = lastRecord.testNumber.match(/LAB-\d{4}-(\d+)/);
    if (match?.[1]) nextSeq = parseInt(match[1], 10) + 1;
  }
  let candidate = `LAB-${year}-${String(nextSeq).padStart(4, "0")}`;
  while (await prisma.bloodLabTest.findUnique({ where: { testNumber: candidate } })) {
    nextSeq++;
    candidate = `LAB-${year}-${String(nextSeq).padStart(4, "0")}`;
  }
  return candidate;
}

export async function getBloodLabTests(search?: string) {
  try {
    await ensureBloodBankTables();
    const where: any = {};
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { testNumber: { contains: q } },
        { patientName: { contains: q } },
        { medicalRecordNo: { contains: q } },
        { nationalId: { contains: q } },
        { doctorName: { contains: q } },
        { hospitalLocation: { contains: q } },
      ];
    }

    const tests = await prisma.bloodLabTest.findMany({
      where,
      orderBy: { testDate: "desc" },
    });

    return { success: true, data: tests };
  } catch (error: any) {
    console.error("Error fetching blood lab tests:", error);
    return { success: false, error: "تعذر تحميل سجل تحاليل بنك الدم" };
  }
}

export async function saveBloodLabTest(data: {
  id?: number;
  caseId?: number;
  patientName: string;
  medicalRecordNo?: string;
  nationalId?: string;
  patientAge?: number;
  patientGender?: string;
  hospitalLocation?: string;
  doctorName?: string;
  hasBloodGroupTest?: boolean;
  bloodGroup?: string;
  rhFactor?: string;
  hasCoombsDirect?: boolean;
  coombsDirect?: string;
  hasCoombsIndirect?: boolean;
  coombsIndirect?: string;
  // Viral Screening
  hasViralScreen?: boolean;
  hcvAb?: string;
  hbsAg?: string;
  hivAgAb?: string;
  syphilisAb?: string;
  // Antibody Screen
  hasAntibodyScreen?: boolean;
  antibodyScreen?: string;
  antibodyDetails?: string;
  testedBy?: string;
  verifiedBy?: string;
  testDate?: string | Date;
  notes?: string;
}): Promise<{ success: boolean; data?: any; error?: string; message?: string }> {
  try {
    await ensureBloodBankTables();
    if (!data.patientName || !data.patientName.trim()) {
      return { success: false, error: "اسم المريض مطلوب لتسجيل الفحص المعملي" };
    }

    let calculatedRh = data.rhFactor;
    if (data.bloodGroup && !calculatedRh) {
      calculatedRh = data.bloodGroup.includes("+") ? "POSITIVE" : data.bloodGroup.includes("-") ? "NEGATIVE" : undefined;
    }

    const realTester = await getCurrentActorName(data.testedBy);
    let resultRecord: any;
    if (data.id) {
      // Update existing record
      resultRecord = await prisma.bloodLabTest.update({
        where: { id: data.id },
        data: {
          caseId: data.caseId || null,
          patientName: data.patientName.trim(),
          medicalRecordNo: data.medicalRecordNo?.trim() || null,
          nationalId: data.nationalId?.trim() || null,
          patientAge: data.patientAge ? Number(data.patientAge) : null,
          patientGender: data.patientGender || null,
          hospitalLocation: data.hospitalLocation?.trim() || null,
          doctorName: data.doctorName?.trim() || null,
          hasBloodGroupTest: data.hasBloodGroupTest ?? true,
          bloodGroup: data.bloodGroup || null,
          rhFactor: calculatedRh || null,
          hasCoombsDirect: data.hasCoombsDirect ?? false,
          coombsDirect: data.coombsDirect || null,
          hasCoombsIndirect: data.hasCoombsIndirect ?? false,
          coombsIndirect: data.coombsIndirect || null,
          hasViralScreen: data.hasViralScreen ?? false,
          hcvAb: data.hcvAb || null,
          hbsAg: data.hbsAg || null,
          hivAgAb: data.hivAgAb || null,
          syphilisAb: data.syphilisAb || null,
          hasAntibodyScreen: data.hasAntibodyScreen ?? false,
          antibodyScreen: data.antibodyScreen || null,
          antibodyDetails: data.antibodyDetails?.trim() || null,
          testedBy: realTester,
          verifiedBy: data.verifiedBy?.trim() || null,
          testDate: data.testDate ? new Date(data.testDate) : new Date(),
          notes: data.notes?.trim() || null,
        },
      });
    } else {
      // Create new record
      const testNum = await generateUniqueLabTestNumber();
      resultRecord = await prisma.bloodLabTest.create({
        data: {
          testNumber: testNum,
          caseId: data.caseId || null,
          patientName: data.patientName.trim(),
          medicalRecordNo: data.medicalRecordNo?.trim() || null,
          nationalId: data.nationalId?.trim() || null,
          patientAge: data.patientAge ? Number(data.patientAge) : null,
          patientGender: data.patientGender || null,
          hospitalLocation: data.hospitalLocation?.trim() || null,
          doctorName: data.doctorName?.trim() || null,
          hasBloodGroupTest: data.hasBloodGroupTest ?? true,
          bloodGroup: data.bloodGroup || null,
          rhFactor: calculatedRh || null,
          hasCoombsDirect: data.hasCoombsDirect ?? false,
          coombsDirect: data.coombsDirect || null,
          hasCoombsIndirect: data.hasCoombsIndirect ?? false,
          coombsIndirect: data.coombsIndirect || null,
          hasViralScreen: data.hasViralScreen ?? false,
          hcvAb: data.hcvAb || null,
          hbsAg: data.hbsAg || null,
          hivAgAb: data.hivAgAb || null,
          syphilisAb: data.syphilisAb || null,
          hasAntibodyScreen: data.hasAntibodyScreen ?? false,
          antibodyScreen: data.antibodyScreen || null,
          antibodyDetails: data.antibodyDetails?.trim() || null,
          testedBy: realTester,
          verifiedBy: data.verifiedBy?.trim() || null,
          testDate: data.testDate ? new Date(data.testDate) : new Date(),
          notes: data.notes?.trim() || null,
        },
      });
    }

    // إذا كانت الحالة مسجلة بالاستقبال وكان فحص الفصيلة محدداً، نقوم بتحديث فصيلة المريض في ملف الحالة
    if (data.caseId && data.bloodGroup) {
      try {
        await prisma.bloodPatientCase.update({
          where: { id: data.caseId },
          data: { bloodGroup: data.bloodGroup },
        });
      } catch (e) {
        console.warn("Could not sync blood group back to patient case:", e);
      }
    }

    await logBloodBankActivity({
      module: "تحاليل المناعة",
      action: data.id ? `تعديل تحليل مناعي (${resultRecord.testNumber})` : `تسجيل تحليل مناعي (${resultRecord.testNumber})`,
      details: `المريض "${data.patientName.trim()}" | الفصيلة: ${data.bloodGroup || "—"} | كومبس مباشر: ${data.coombsDirect || "—"} | غير مباشر: ${data.coombsIndirect || "—"}`,
      actorFallback: realTester,
      status: "success",
      dedupeId: `bb-lab-${resultRecord.id}`,
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: resultRecord,
      message: data.id ? "✅ تم تحديث نتائج الفحص بنجاح" : `🎉 تم تسجيل الفحص المعملي بنجاح برقم: ${resultRecord.testNumber}`,
    };
  } catch (error: any) {
    console.error("Error saving blood lab test:", error);
    return { success: false, error: `تعذر حفظ وتسجيل الفحص المعملي: ${error?.message || ""}`.trim() };
  }
}

export async function deleteBloodLabTest(id: number): Promise<{ success: boolean; error?: string }> {
  try {
    const deleted = await prisma.bloodLabTest.delete({
      where: { id },
    });
    await logBloodBankActivity({
      module: "تحاليل المناعة",
      action: `حذف سجل تحليل مناعي (${deleted.testNumber})`,
      details: `حذف تحليل المريض "${deleted.patientName}" (${deleted.testNumber})`,
      status: "warning",
    });
    revalidatePath("/blood-bank");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting blood lab test:", error);
    return { success: false, error: "تعذر حذف سجل الفحص المعملي" };
  }
}

/**
 * إعادة ترقيم وتسلسل أكياس الدم السابقة في قاعدة البيانات لتصبح متتابعة رسمياً (Serial):
 * DN-YYYY-0001, DN-YYYY-0002... مع المحافظة على ترابط المشتقات المأخوذة من نفس الكيس الخام
 * وتصحيح أي تكرار لواحق مثل -RBC-RBC
 */
export async function resequenceExistingBloodBags(): Promise<{
  success: boolean;
  count?: number;
  message?: string;
  error?: string;
}> {
  try {
    const year = new Date().getFullYear();
    // جلب جميع أكياس التبرع أو التي تتبع نمط DN- أو D-
    const units = await prisma.bloodUnit.findMany({
      where: {
        OR: [
          { bagNumber: { startsWith: "DN-" } },
          { bagNumber: { startsWith: "D-" } },
          { sourceType: "DONOR" },
        ],
      },
      orderBy: [
        { receivedDate: "asc" },
        { createdAt: "asc" },
        { id: "asc" },
      ],
    });

    if (units.length === 0) {
      return { success: true, count: 0, message: "لا توجد أكياس تبرع بحاجة لإعادة التسلسل." };
    }

    // تجميع الوحدات حسب الكيس الخام الأساسي
    const donationGroups = new Map<string, typeof units>();

    for (const u of units) {
      let rawBase = u.bagNumber.trim();
      const rawMatch = u.notes ? u.notes.match(/الكيس الخام \(([^)]+)\)/) : null;
      if (rawMatch && rawMatch[1]) {
        rawBase = rawMatch[1].trim();
      }
      const cleanBase = rawBase.replace(/(-(RBC|FFP|FP|PLT|CRYO|CSP)(-\d+)?)+$/gi, "").trim();

      const existing = donationGroups.get(cleanBase) || [];
      existing.push(u);
      donationGroups.set(cleanBase, existing);
    }

    // المرحلة 1: إسناد أرقام مؤقتة لتجنب تعارض القيد الفريد (Unique constraint)
    for (const u of units) {
      await prisma.bloodUnit.update({
        where: { id: u.id },
        data: { bagNumber: `TEMP_RES_${u.id}` },
      });
    }

    let seqCounter = 1;
    let updatedCount = 0;

    // المرحلة 2: تطبيق التسلسل الجديد المتتابع
    for (const [oldBase, groupUnits] of donationGroups.entries()) {
      const newBaseNumber = `DN-${year}-${String(seqCounter).padStart(4, "0")}`;
      seqCounter++;

      for (const u of groupUnits) {
        let suffix = "";

        if (u.component.toLowerCase().includes("rbc") || u.component.includes("حمراء")) {
          suffix = "-RBC";
        } else if (u.component.trim().toUpperCase() === "FP" || u.component.toUpperCase().includes("FROZEN PLASMA (FP)")) {
          suffix = "-FP";
        } else if (u.component.toUpperCase().includes("FFP") || u.component.includes("بلازما")) {
          suffix = "-FFP";
        } else if (u.component.toUpperCase().includes("PLT") || u.component.includes("صفائح")) {
          const pltMatch = (u.notes || "").match(/-PLT-(\d+)/i) || (u.barcode || "").match(/-PLT-(\d+)/i);
          suffix = pltMatch ? `-PLT-${pltMatch[1]}` : "-PLT";
        } else if (u.component.toUpperCase().includes("CRYO") || u.component.includes("كرايو")) {
          suffix = "-CRYO";
        } else if (u.component.toUpperCase().includes("CSP")) {
          suffix = "-CSP";
        }

        const newBagNumber = `${newBaseNumber}${suffix}`;
        const newBarcode = `*H${newBagNumber}${u.bloodGroup}*`;

        await prisma.bloodUnit.update({
          where: { id: u.id },
          data: {
            bagNumber: newBagNumber,
            barcode: newBarcode,
            notes: u.notes
              ? u.notes.replace(/الكيس الخام \([^)]+\)/g, `الكيس الخام (${newBaseNumber})`)
              : `مشتق مفصول من الكيس الخام (${newBaseNumber})`,
          },
        });

        // تحديث الفحوصات والتوافقات والإعدامات المرتبطة
        await prisma.bloodCrossMatch.updateMany({
          where: { unitId: u.id },
          data: { bagNumber: newBagNumber },
        });

        await prisma.bloodDisposalLog.updateMany({
          where: {
            OR: [
              { bagNumber: oldBase },
              { bagNumber: { startsWith: `${oldBase}-` } },
            ],
            component: u.component,
          },
          data: { bagNumber: newBagNumber },
        });

        await prisma.bloodSerologyTest.updateMany({
          where: {
            OR: [
              { bagNumber: oldBase },
              { bagNumber: `${oldBase}${suffix}` },
            ],
          },
          data: {
            bagNumber: newBagNumber,
            barcode: `*SER-${newBagNumber}*`,
          },
        });

        // تحديث الحالات المحجوزة
        const cases = await prisma.bloodPatientCase.findMany({
          where: { assignedBags: { contains: oldBase } },
        });
        for (const pc of cases) {
          if (pc.assignedBags) {
            await prisma.bloodPatientCase.update({
              where: { id: pc.id },
              data: { assignedBags: pc.assignedBags.replace(new RegExp(oldBase, "g"), newBaseNumber) },
            });
          }
        }

        // تحديث سجلات المتبرعين
        const donors = await prisma.bloodDonor.findMany({
          where: { medicalNotes: { contains: oldBase } },
        });
        for (const d of donors) {
          if (d.medicalNotes) {
            await prisma.bloodDonor.update({
              where: { id: d.id },
              data: { medicalNotes: d.medicalNotes.replace(new RegExp(oldBase, "g"), newBaseNumber) },
            });
          }
        }

        updatedCount++;
      }
    }

    revalidatePath("/blood-bank");
    return {
      success: true,
      count: updatedCount,
      message: `تمت بنجاح إعادة ترقيم وتسلسل ${updatedCount} كيس دم ومشتق وفق النمط المتتابع (Serial) لعام ${year}.`,
    };
  } catch (error: any) {
    console.error("Error resequencing blood bags:", error);
    return { success: false, error: error.message || "حدث خطأ أثناء إعادة ترتيب تسلسل الأكياس." };
  }
}

// =========================================================================
// 9. خدمات المعالجة المتخصصة وتقسيم الأكياس (Filtration, Irradiation, Washing, Aliquoting)
// =========================================================================
export async function modifyBloodUnitComponent(data: {
  unitId: number;
  modificationType: "FILTRATION" | "IRRADIATION" | "WASHING" | "IRRADIATED_FILTERED" | "IRRADIATED_PLATELETS";
  systemType?: "OPEN" | "CLOSED";
  chemistName?: string;
  notes?: string;
}): Promise<{ success: boolean; data?: any; message?: string; error?: string }> {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id: data.unitId } });
    if (!unit) return { success: false, error: "كيس الدم غير موجود في النظام" };

    let newComponent = unit.component;
    let modLabel = "";
    let newExpiry = unit.expiryDate ? new Date(unit.expiryDate) : new Date();
    const now = new Date();
    const sysType = data.systemType || "CLOSED";

    const donationBase = unit.donationDate
      ? new Date(unit.donationDate)
      : unit.receivedDate
        ? new Date(unit.receivedDate)
        : unit.createdAt
          ? new Date(unit.createdAt)
          : null;
    const ageDays = donationBase
      ? Math.max(0, Math.floor((now.getTime() - donationBase.getTime()) / (24 * 60 * 60 * 1000)))
      : 0;

    if (data.modificationType === "FILTRATION") {
      if (ageDays > 5) {
        return {
          success: false,
          error: `⚠️ شرط الفلترة: لابد أن يكون تاريخ التبرع لم يمر عليه أكثر من 5 أيام (عمر الكيس الحالي: ${ageDays} يوم).`,
        };
      }
      newComponent = "Filtered Packed RBCs";
      if (sysType === "OPEN") {
        modLabel = "فلترة الكيس (Filtration - Open System | صلاحية 24 ساعة)";
        newExpiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      } else {
        modLabel = "فلترة الكيس (Filtration - Closed System | نفس الصلاحية الأصلية)";
      }
    } else if (data.modificationType === "IRRADIATION") {
      if (ageDays > 28) {
        return {
          success: false,
          error: `⚠️ شرط التشعيع: لابد أن يكون تاريخ التبرع لم يمر عليه أكثر من 28 يوماً (عمر الكيس الحالي: ${ageDays} يوم).`,
        };
      }
      newComponent = "Irradiated Packed RBCs";
      modLabel = "تشعيع الكيس (Irradiation | 14 يوماً أو الانتهاء الأصلي أيهما أقرب)";
      const irradMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      if (irradMax < newExpiry) newExpiry = irradMax;
    } else if (data.modificationType === "WASHING") {
      newComponent = "Washed Packed RBCs";
      modLabel = "غسيل الكيس (Washing | صلاحية 24 ساعة من الاعتماد)";
      newExpiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    } else if (data.modificationType === "IRRADIATED_FILTERED") {
      if (ageDays > 5) {
        return {
          success: false,
          error: `⚠️ شرط الفلترة والتشعيع: لابد أن يكون تاريخ التبرع لم يمر عليه أكثر من 5 أيام (عمر الكيس الحالي: ${ageDays} يوم).`,
        };
      }
      newComponent = "Irradiated, Filtered Packed RBCs";
      if (sysType === "OPEN") {
        modLabel = "فلترة وتشعيع (Open System | صلاحية 24 ساعة)";
        newExpiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      } else {
        modLabel = "فلترة وتشعيع (Closed System | 14 يوماً أو الانتهاء الأصلي أيهما أقرب)";
        const irradMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
        if (irradMax < newExpiry) newExpiry = irradMax;
      }
    } else if (data.modificationType === "IRRADIATED_PLATELETS") {
      newComponent = "Irradiated Platelets";
      modLabel = "تشعيع الصفائح الدموية (Irradiated Platelets | نفس الصلاحية)";
    }

    const realChemist = await getCurrentActorName(data.chemistName);
    const auditLine = `[تجهيز: ${modLabel} بواسطة ${realChemist}${data.notes ? ` - ${data.notes}` : ""}]`;
    const updated = await prisma.bloodUnit.update({
      where: { id: unit.id },
      data: {
        component: newComponent,
        expiryDate: newExpiry,
        notes: unit.notes ? `${unit.notes}\n${auditLine}` : auditLine,
      },
    });

    await logBloodBankActivity({
      module: "المشتقات",
      action: `${modLabel} (#${unit.bagNumber})`,
      details: `تجهيز الكيس #${unit.bagNumber} -> ${newComponent}`,
      actorFallback: realChemist,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: updated,
      message: `تم تنفيذ (${modLabel}) بنجاح على الكيس #${unit.bagNumber} وأصبح نوعه: ${newComponent}`,
    };
  } catch (error: any) {
    console.error("Error modifying blood unit:", error);
    return { success: false, error: error.message || "تعذر تعديل وتجهيز كيس الدم" };
  }
}

export async function aliquotBloodUnit(data: {
  unitId: number;
  partsCount: number;
  plateletUnitsPerBag?: 6 | 12;
  chemistName?: string;
  notes?: string;
}): Promise<{ success: boolean; data?: any[]; message?: string; error?: string }> {
  try {
    const unit = await prisma.bloodUnit.findUnique({ where: { id: data.unitId } });
    if (!unit) return { success: false, error: "كيس الدم غير موجود" };

    const count = Math.max(2, Math.min(12, Number(data.partsCount) || 2));
    const perBagVolume = Math.max(20, Math.floor((Number(unit.volumeMl) || 300) / count));
    const isPlt =
      (unit.component || "").toLowerCase().includes("plt") ||
      (unit.component || "").toLowerCase().includes("platelet") ||
      (unit.component || "").includes("صفائح");

    const childComponent = isPlt
      ? `Aliquot Platelets (${data.plateletUnitsPerBag || 6} Units)`
      : `Aliquot ${unit.component} (قربة صغيرة)`;

    const realChemist = await getCurrentActorName(data.chemistName);
    const createdBags: any[] = [];
    for (let i = 1; i <= count; i++) {
      const childBagNumber = `${unit.bagNumber}-Q${i}`;
      const childBarcode = `${unit.barcode || unit.bagNumber}-Q${i}`;
      const created = await prisma.bloodUnit.create({
        data: {
          bagNumber: childBagNumber,
          lineNo: unit.lineNo ? `${unit.lineNo}-Q${i}` : null,
          lotNumber: unit.lotNumber,
          barcode: childBarcode,
          bloodGroup: unit.bloodGroup,
          component: childComponent,
          unitsCount: isPlt ? (data.plateletUnitsPerBag || 6) : 1,
          volumeMl: perBagVolume,
          sourceType: unit.sourceType,
          supplierName: unit.supplierName,
          invoiceNumber: unit.invoiceNumber,
          receivedDate: unit.receivedDate,
          donationDate: unit.donationDate,
          expiryDate: unit.expiryDate,
          storageLocation: unit.storageLocation,
          chemistName: realChemist,
          status: "AVAILABLE",
          notes: `قربة صغيرة مقسمة (${i}/${count}) من الكيس الأصلي #${unit.bagNumber}${data.notes ? ` | ${data.notes}` : ""}`,
        },
      });
      createdBags.push(created);
    }

    // Mark parent unit as PROCESSED so it is not double-counted in available stock
    await prisma.bloodUnit.update({
      where: { id: unit.id },
      data: {
        status: "PROCESSED",
        notes: `${unit.notes || ""}\n[تم تقسيم الكيس (Aliquoting) إلى ${count} قِرَب صغيرة]`.trim(),
      },
    });

    await logBloodBankActivity({
      module: "المشتقات",
      action: `تقسيم كيس لقِرَب صغيرة (#${unit.bagNumber})`,
      details: `تقسيم الكيس #${unit.bagNumber} (${unit.component}) إلى ${count} قربة صغيرة (${perBagVolume} مل لكل قربة)`,
      actorFallback: realChemist,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      data: createdBags,
      message: `تم تقسيم الكيس #${unit.bagNumber} بنجاح إلى ${count} قِرَب صغيرة وإضافتها للثلاجات.`,
    };
  } catch (error: any) {
    console.error("Error aliquoting blood unit:", error);
    return { success: false, error: error.message || "تعذر تقسيم الكيس إلى قرب صغيرة" };
  }
}

// =========================================================================
// 10. التبرع بالصفائح الدموية وجدولة المواعيد (Platelet Apheresis & Scheduling)
// =========================================================================
export async function getPlateletDonations(search?: string) {
  try {
    await ensureBloodBankTables();
    let rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT * FROM "BloodPlateletDonation" ORDER BY "appointmentDate" DESC, "id" DESC`
    );
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          (r.donorName || "").toLowerCase().includes(q) ||
          (r.appointmentCode || "").toLowerCase().includes(q) ||
          (r.phone || "").includes(q) ||
          (r.nationalId || "").includes(q)
      );
    }
    return { success: true, data: rows };
  } catch (error: any) {
    console.error("Error fetching platelet donations:", error);
    return { success: false, data: [], error: error.message || "تعذر تحميل مواعيد التبرع بالصفائح" };
  }
}

export async function createPlateletDonation(data: {
  donorName: string;
  phone?: string;
  nationalId?: string;
  bloodGroup: string;
  heightCm: number;
  weightKg: number;
  hctPercent: number;
  plateletsCount: number;
  machineName?: string;
  appointmentDate: string;
  unitsCollected?: number;
  notes?: string;
}) {
  try {
    await ensureBloodBankTables();
    const year = new Date().getFullYear();
    const existing: any[] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) as cnt FROM "BloodPlateletDonation"`
    );
    const seq = Number(existing?.[0]?.cnt || 0) + 1;
    const code = `PLT-${year}-${String(seq).padStart(4, "0")}-${Math.floor(10 + Math.random() * 89)}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO "BloodPlateletDonation" (
        "appointmentCode", "donorName", "phone", "nationalId", "bloodGroup",
        "heightCm", "weightKg", "hctPercent", "plateletsCount", "machineName",
        "appointmentDate", "status", "unitsCollected", "notes", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      code,
      data.donorName.trim(),
      data.phone?.trim() || null,
      data.nationalId?.trim() || null,
      data.bloodGroup,
      Number(data.heightCm) || 0,
      Number(data.weightKg) || 0,
      Number(data.hctPercent) || 0,
      Number(data.plateletsCount) || 0,
      data.machineName || "جهاز فصل الصفائح Trima Accel #1",
      new Date(data.appointmentDate).toISOString(),
      Number(data.unitsCollected) || 6,
      data.notes?.trim() || null
    );

    await logBloodBankActivity({
      module: "فصل الصفائح",
      action: `حجز موعد تبرع صفائح (${code})`,
      details: `المتبرع "${data.donorName.trim()}" (${data.bloodGroup}) | موعد: ${new Date(data.appointmentDate).toLocaleDateString("ar-EG")}`,
      status: "info",
    });

    revalidatePath("/blood-bank");
    return { success: true, message: `تم حجز موعد التبرع بالصفائح الدموية للمتبرع (${data.donorName}) بنجاح بكود ${code}` };
  } catch (error: any) {
    console.error("Error creating platelet donation:", error);
    return { success: false, error: error.message || "تعذر تسجيل موعد التبرع بالصفائح" };
  }
}

export async function updatePlateletDonationStatus(data: {
  id: number;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  splitIntoBags?: number;
  unitsPerBag?: 6 | 12;
}) {
  try {
    await ensureBloodBankTables();
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT * FROM "BloodPlateletDonation" WHERE "id" = ?`,
      data.id
    );
    const appt = rows?.[0];
    if (!appt) return { success: false, error: "الموعد غير موجود" };

    let generatedBagInfo = appt.bagNumber || null;

    const realPlateletActor = await getCurrentActorName();
    // إذا تم إتمام الجلسة بنجاح -> إدخال أكياس الصفائح للثلاجة تلقائياً (مع إمكانية التقسيم 6 أو 12 وحدة)
    if (data.status === "COMPLETED" && appt.status !== "COMPLETED") {
      const bagsCount = Math.max(1, Number(data.splitIntoBags) || 1);
      const unitsPer = data.unitsPerBag || (Number(appt.unitsCollected) === 12 ? 12 : 6);
      const now = new Date();
      const expiry = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000); // Platelets 5 days expiry
      const baseBag = await getNextSequentialBagNumber();
      const bagNames: string[] = [];

      for (let i = 1; i <= bagsCount; i++) {
        const bNum = bagsCount > 1 ? `${baseBag}-PLT-${i}` : `${baseBag}-PLT`;
        await prisma.bloodUnit.create({
          data: {
            bagNumber: bNum,
            barcode: `*${bNum}*`,
            bloodGroup: appt.bloodGroup,
            component: bagsCount > 1 ? `Aliquot Platelets (${unitsPer} Units)` : "Platelets",
            unitsCount: unitsPer,
            volumeMl: unitsPer === 12 ? 300 : 200,
            sourceType: "DONOR",
            supplierName: `متبرع صفائح: ${appt.donorName}`,
            receivedDate: now,
            donationDate: now,
            expiryDate: expiry,
            storageLocation: "حضانة الصفائح (Platelet Agitator 22°C)",
            chemistName: realPlateletActor,
            status: "PENDING_SEROLOGY",
            notes: `جلسة فصادة صفائح (${appt.appointmentCode}) | الطول: ${appt.heightCm}سم | الوزن: ${appt.weightKg}كجم | HCT: ${appt.hctPercent}% | PLT: ${appt.plateletsCount}`,
          },
        });
        bagNames.push(bNum);
      }

      // إنشاء سجل مبدئي لعينات السيرولوجي (الأنبوبتين) بانتظار الاستلام والفحص في معمل السيرولوجي
      try {
        await prisma.bloodSerologyTest.create({
          data: {
            bagNumber: baseBag,
            barcode: `*H${baseBag}PENDING*`,
            hiv: "NEGATIVE",
            hcv: "NEGATIVE",
            hbsAg: "NEGATIVE",
            syphilis: "NEGATIVE",
            resultStatus: "PENDING",
            sampleReceived: false,
            serologyBloodGroup: null,
            notes: `بانتظار استلام أنبوبتي السيرولوجي من جلسة الصفائح (${appt.appointmentCode})`,
          },
        });
      } catch (serErr) {
        console.warn("Platelet serology record warning:", serErr);
      }

      generatedBagInfo = bagNames.join(", ");
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "BloodPlateletDonation" SET "status" = ?, "bagNumber" = ?, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
      data.status,
      generatedBagInfo,
      data.id
    );

    await logBloodBankActivity({
      module: "فصل الصفائح",
      action: `تحديث جلسة صفائح (${appt.appointmentCode}) -> ${data.status}`,
      details: `المتبرع "${appt.donorName}"${generatedBagInfo ? ` | الأكياس: ${generatedBagInfo}` : ""}`,
      actorFallback: realPlateletActor,
      status: data.status === "COMPLETED" ? "success" : data.status === "CANCELLED" ? "warning" : "info",
    });

    revalidatePath("/blood-bank");
    return {
      success: true,
      message:
        data.status === "COMPLETED"
          ? `تم إتمام جلسة الصفائح (${generatedBagInfo}) وإرسالها للمشتقات بانتظار السيرولوجي والمطابقة المزدوجة قبل دخول الرصيد الحي.`
          : `تم تحديث حالة الموعد بنجاح`,
    };
  } catch (error: any) {
    console.error("Error updating platelet donation:", error);
    return { success: false, error: error.message || "تعذر تحديث حالة الجلسة" };
  }
}

export async function deletePlateletDonation(id: number) {
  try {
    await ensureBloodBankTables();
    await prisma.$executeRawUnsafe(`DELETE FROM "BloodPlateletDonation" WHERE "id" = ?`, id);
    await logBloodBankActivity({
      module: "فصل الصفائح",
      action: `حذف موعد صفائح (#${id})`,
      details: `تم حذف سجل موعد الصفائح رقم #${id}`,
      status: "warning",
    });
    revalidatePath("/blood-bank");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || "تعذر حذف الموعد" };
  }
}

/**
 * استعلام مجمّع فائق السرعة لبرنامج الدم المصغر (رحلة خادم واحدة بدل 6 رحلات)
 */
export async function getBloodBankLiteBundle() {
  try {
    await ensureBloodBankTables();
    const [units, issuances, donors, cases, disposalLogs] = await Promise.all([
      prisma.bloodUnit.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.bloodIssuance.findMany({
        where: { NOT: { crossMatchResult: "INCOMPATIBLE" } },
        orderBy: { issuingDate: "desc" },
        take: 250,
        include: { unit: true },
      }),
      prisma.bloodDonor.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.bloodPatientCase.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.bloodDisposalLog.findMany({
        orderBy: { disposalDate: "desc" },
        take: 150,
      }),
    ]);

    const totalAvailable = units.filter(
      (u) => u.status === "AVAILABLE" || u.status === "RESERVED" || u.status === "COMPATIBLE"
    ).length;

    return {
      success: true,
      data: {
        units,
        issuances,
        donors,
        cases,
        disposalLogs,
        metrics: { totalAvailable },
      },
    };
  } catch (error: any) {
    console.error("Error in getBloodBankLiteBundle:", error);
    return {
      success: false,
      data: { units: [], issuances: [], donors: [], cases: [], disposalLogs: [], metrics: { totalAvailable: 0 } },
    };
  }
}
