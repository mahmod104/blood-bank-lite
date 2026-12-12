"use server";

import { prisma } from "@/lib/prisma";
import { getAuthSession } from "@/actions/authActions";
import { resolveRealEmployeeName } from "@/lib/auditHelpers";
import {
  formatCairoDate,
  formatCairoTime,
  formatCairoTimeWithSeconds,
  formatCairoDateStandard,
  getRelativeTimeArabic,
  getCairoDayRange,
} from "@/lib/dateUtils";

export interface LogAuditParams {
  action: string;
  details: string;
  userId?: number;
}

export interface RealAuditItem {
  id: string;
  userName: string;
  action: string;
  module: string;
  details: string;
  timestamp: string;
  timeOnly: string;
  dateOnly: string;
  relativeTime: string;
  rawDate: string;
  status: "success" | "warning" | "error" | "info";
}

export interface AuditStats {
  totalEvents: number;
  todayEvents: number;
  criticalCount: number;
  lastActivityTime: string;
}

export async function logAuditEvent({ action, details, userId }: LogAuditParams) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        details,
        userId: userId || null,
      },
    });
  } catch (error) {
    console.warn("Could not write audit log entry:", error);
  }
}

export async function logBloodBankActivity(params: {
  module: string;
  action: string;
  details: string;
  actorFallback?: string;
  status?: "success" | "warning" | "error" | "info";
  dedupeId?: string;
}) {
  try {
    const session = await getAuthSession();
    const actor = resolveRealEmployeeName(session?.name, params.actorFallback, session?.email);
    const status = params.status || "info";
    const refPart = params.dedupeId ? ` | ref:${params.dedupeId}` : "";
    const userId = typeof session?.employeeId === "number" ? session.employeeId : null;

    await prisma.auditLog.create({
      data: {
        userId,
        action: `[بنك الدم | ${params.module} | ${status}${refPart}] ${params.action}`,
        details: `${params.details} — [المنفذ: ${actor}]`,
      },
    });
  } catch (error) {
    console.warn("Could not write Blood Bank activity log:", error);
  }
}

function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "-";
  return `${formatCairoDateStandard(d)} - ${formatCairoTimeWithSeconds(d)}`;
}

function buildItem(
  base: Omit<RealAuditItem, "timeOnly" | "dateOnly" | "relativeTime">
): RealAuditItem {
  const d = new Date(base.rawDate);
  return {
    ...base,
    timeOnly: formatCairoTimeWithSeconds(d),
    dateOnly: formatCairoDateStandard(d),
    relativeTime: getRelativeTimeArabic(d),
  };
}

export async function getUniversalAuditLogsAction(
  scope: "ACCOUNTING" | "BLOOD_BANK" | "INVENTORY" | "SALES" | "HR" | "CARS" | "ALL" = "ALL",
  options?: { dateFrom?: string; dateTo?: string; loadAll?: boolean }
): Promise<{ success: boolean; logs: RealAuditItem[]; stats: AuditStats; hasMore?: boolean }> {
  try {
    const allItems: RealAuditItem[] = [];
    const hasCustomDateRange = Boolean(options?.dateFrom || options?.dateTo);
    const loadAll = Boolean(options?.loadAll || hasCustomDateRange);
    const startBound = options?.dateFrom
      ? getCairoDayRange(new Date(`${options.dateFrom}T12:00:00Z`)).startOfDay
      : undefined;
    const endBound = options?.dateTo
      ? getCairoDayRange(new Date(`${options.dateTo}T12:00:00Z`)).endOfDay
      : undefined;
    const buildDateFilter = () =>
      startBound || endBound
        ? {
            ...(startBound ? { gte: startBound } : {}),
            ...(endBound ? { lte: endBound } : {}),
          }
        : undefined;
    const dateFilter = buildDateFilter();

    const auditWhere = {
      ...(scope === "BLOOD_BANK"
        ? {
            OR: [
              { action: { contains: "بنك الدم" } },
              { action: { contains: "دم" } },
              { action: { contains: "ترخيص" } },
              { action: { contains: "نسخ" } },
              { action: { contains: "أمان" } },
            ],
          }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    // 1. Dedicated System AuditLog entries (unlimited when loadAll or date-filtered; fast batch on initial load)
    const [auditLogs, totalAuditCount] = await Promise.all([
      prisma.auditLog.findMany({
        where: auditWhere,
        orderBy: { createdAt: "desc" },
        ...(loadAll ? {} : { take: scope === "BLOOD_BANK" ? 60 : 80 }),
      }),
      loadAll ? Promise.resolve(0) : prisma.auditLog.count({ where: auditWhere }).catch(() => 0),
    ]);

    // Resolve user names for any legacy AuditLog rows that only have userId
    const rawUserIds = Array.from(
      new Set(auditLogs.map((l) => l.userId).filter((id): id is number => typeof id === "number" && id > 0))
    );
    const userNameMap = new Map<number, string>();
    if (rawUserIds.length > 0) {
      const [emps, users] = await Promise.all([
        prisma.employee.findMany({ where: { id: { in: rawUserIds } }, select: { id: true, name: true } }).catch(() => []),
        prisma.user.findMany({ where: { id: { in: rawUserIds } }, select: { id: true, name: true } }).catch(() => []),
      ]);
      for (const u of users) if (u.name) userNameMap.set(u.id, u.name);
      for (const e of emps) if (e.name) userNameMap.set(e.id, e.name);
    }

    const coveredBloodBankRefs = new Set<string>();

    for (const log of auditLogs) {
      let isScopeRelevant = true;
      let moduleName = "المنظومة والأمان";
      let cleanAction = log.action;
      let cleanDetails = log.details;
      let parsedStatus: "success" | "warning" | "error" | "info" =
        log.action.includes("فشل") || log.details.includes("خطأ") ? "error" : "success";
      let resolvedActor = log.userId ? (userNameMap.get(log.userId) || `مستخدم #${log.userId}`) : "النظام / المشرف";

      // Extract structured Blood Bank metadata tag if present:
      // [بنك الدم | <module> | <status>( | ref:<id>)?] <action>
      const bbTagMatch = cleanAction.match(/^\[بنك الدم\s*\|\s*([^|\]]+)\|\s*(success|warning|error|info)(?:\s*\|\s*ref:([^\]]+))?\]\s*(.*)$/);
      if (bbTagMatch) {
        moduleName = bbTagMatch[1].trim();
        parsedStatus = bbTagMatch[2] as "success" | "warning" | "error" | "info";
        if (bbTagMatch[3]) coveredBloodBankRefs.add(bbTagMatch[3].trim());
        cleanAction = bbTagMatch[4].trim();
      }

      // Extract real actor name suffix: — [المنفذ: <name>]
      const actorMatch = cleanDetails.match(/\s*—\s*\[المنفذ:\s*([^\]]+)\]\s*$/);
      if (actorMatch) {
        resolvedActor = actorMatch[1].trim();
        cleanDetails = cleanDetails.slice(0, actorMatch.index).trim();
      }

      if (scope === "ACCOUNTING") {
        isScopeRelevant = log.action.includes("حساب") || log.action.includes("مال") || log.details.includes("مال") || log.action.includes("ترخيص") || log.action.includes("نسخ") || log.action.includes("أمان");
        if (!bbTagMatch) moduleName = "أمان الحسابات";
      } else if (scope === "BLOOD_BANK") {
        isScopeRelevant = Boolean(bbTagMatch) || log.action.includes("دم") || log.action.includes("ترخيص") || log.action.includes("نسخ") || log.action.includes("أمان");
        if (!bbTagMatch) moduleName = "أمان بنك الدم";
      } else if (scope === "INVENTORY") {
        isScopeRelevant = log.action.includes("مخزن") || log.action.includes("صنف") || log.action.includes("ترخيص") || log.action.includes("نسخ");
        if (!bbTagMatch) moduleName = "أمان المخازن";
      } else if (scope === "SALES") {
        isScopeRelevant = log.action.includes("بيع") || log.action.includes("فاتورة") || log.action.includes("ترخيص") || log.action.includes("نسخ");
        if (!bbTagMatch) moduleName = "أمان المبيعات";
      } else if (scope === "CARS") {
        isScopeRelevant = log.action.includes("سيار") || log.action.includes("معرض") || log.action.includes("عقد") || log.action.includes("عمول") || log.action.includes("ترخيص") || log.action.includes("نسخ") || log.action.includes("أمان");
        if (!bbTagMatch) moduleName = "أمان معارض السيارات";
      }

      if (isScopeRelevant) {
        allItems.push(
          buildItem({
            id: `audit-${log.id}`,
            userName: resolvedActor,
            action: cleanAction,
            module: moduleName,
            details: cleanDetails,
            timestamp: formatDateTime(log.createdAt),
            rawDate: log.createdAt.toISOString(),
            status: parsedStatus,
          })
        );
      }
    }

    // 2. Scope: ACCOUNTING
    if (scope === "ACCOUNTING" || scope === "ALL") {
      const [
        journalEntries,
        vouchers,
        transfers,
        cheques,
        assets,
        depreciations,
        reconciliations,
        taxes,
      ] = await Promise.all([
        prisma.journalEntry.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
        prisma.accountingVoucher.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
        prisma.treasuryTransfer.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.chequePortfolio.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
        prisma.fixedAsset.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.assetDepreciationLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.bankReconciliation.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
        prisma.taxDeclarationLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
      ]);

      // Journal Entries
      for (const je of journalEntries) {
        const isPosted = je.status === "POSTED";
        allItems.push(
          buildItem({
            id: `je-${je.id}`,
            userName: "المحاسب المالي",
            action: isPosted ? "ترحيل قيد يومية" : "إنشاء قيد يومية مسودة",
            module: "دفتر اليومية العامة",
            details: `قيد رقم #${je.entryNumber || je.id} - ${je.description || "قيد محاسبي"} بمبلغ إجمالي ${je.totalDebit.toLocaleString()} ج.م (الحالة: ${isPosted ? "مرحل ومعتمد" : "مسودة"})`,
            timestamp: formatDateTime(je.createdAt),
            rawDate: je.createdAt.toISOString(),
            status: isPosted ? "success" : "info",
          })
        );
      }

      // Vouchers
      for (const v of vouchers) {
        const isReceipt = v.type === "RECEIPT";
        allItems.push(
          buildItem({
            id: `v-${v.id}`,
            userName: "أمين الخزينة",
            action: isReceipt ? "إصدار سند قبض نقدية" : "إصدار سند صرف نقدية",
            module: "سندات القبض والصرف",
            details: `سند رقم #${v.voucherNumber || v.id} بمبلغ ${v.amount.toLocaleString()} ج.م لـ "${v.partnerName || "غير محدد"}" - البيان: ${v.notes || "معاملة مالية"}`,
            timestamp: formatDateTime(v.createdAt),
            rawDate: v.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      // Treasury Transfers
      for (const t of transfers) {
        allItems.push(
          buildItem({
            id: `tf-${t.id}`,
            userName: "إدارة الخزينة",
            action: "تحويل مالي بين الخزائن/البنوك",
            module: "الخزائن والبنوك",
            details: `تحويل مبلغ ${t.amount.toLocaleString()} ج.م من خزينة #${t.fromTreasuryId} إلى خزينة #${t.toTreasuryId} - الملاحظة: ${t.notes || "تحويل داخلي"}`,
            timestamp: formatDateTime(t.createdAt),
            rawDate: t.createdAt.toISOString(),
            status: "info",
          })
        );
      }

      // Cheques
      for (const chq of cheques) {
        const statusText = chq.status === "CLEARED" ? "تم التحصيل/الصرف" : chq.status === "BOUNCED" ? "مرتد ومرفوض" : "تحت التحصيل";
        allItems.push(
          buildItem({
            id: `chq-${chq.id}`,
            userName: "محفظة الشيكات",
            action: chq.type === "RECEIVABLE" ? `شيك قبض (#${chq.chequeNumber})` : `شيك دفع (#${chq.chequeNumber})`,
            module: "الشيكات والأوراق المالية",
            details: `شيك رقم ${chq.chequeNumber} بنك "${chq.bankName}" بمبلغ ${chq.amount.toLocaleString()} ج.م (الحالة: ${statusText})`,
            timestamp: formatDateTime(chq.updatedAt || chq.createdAt),
            rawDate: (chq.updatedAt || chq.createdAt).toISOString(),
            status: chq.status === "BOUNCED" ? "error" : chq.status === "CLEARED" ? "success" : "warning",
          })
        );
      }

      // Fixed Assets
      for (const asset of assets) {
        allItems.push(
          buildItem({
            id: `fa-${asset.id}`,
            userName: "إدارة الأصول",
            action: asset.status === "DISPOSED" ? `استبعاد أصل ثابت (${asset.name})` : `شراء وإثبات أصل ثابت (${asset.name})`,
            module: "الأصول الثابتة",
            details: `أصل "${asset.name}" (كود: ${asset.code}) تكلفة الشراء ${asset.purchaseCost.toLocaleString()} ج.م بنسبة إهلاك ${asset.annualRate}% سنوياً`,
            timestamp: formatDateTime(asset.createdAt),
            rawDate: asset.createdAt.toISOString(),
            status: asset.status === "DISPOSED" ? "warning" : "success",
          })
        );
      }

      // Asset Depreciations
      for (const dep of depreciations) {
        allItems.push(
          buildItem({
            id: `dep-${dep.id}`,
            userName: "محرك الإهلاك الآلي",
            action: "احتساب وترحيل قسط إهلاك",
            module: "الأصول الثابتة والإهلاك",
            details: `ترحيل قسط إهلاك "${dep.periodName}" بمبلغ ${dep.amount.toLocaleString()} ج.م للأصل #${dep.assetId} مع إنشاء قيد يومية آلي`,
            timestamp: formatDateTime(dep.createdAt),
            rawDate: dep.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      // Bank Reconciliations
      for (const rec of reconciliations) {
        const isDiff = Math.abs(rec.difference) > 0.01;
        allItems.push(
          buildItem({
            id: `rec-${rec.id}`,
            userName: "التسويات البنكية",
            action: "إجراء مطابقة وتسوية بنكية",
            module: "التسويات والمطابقات",
            details: `مذكرة تسوية تاريخ ${formatCairoDate(rec.statementDate)} - رصيد الدفاتر: ${rec.bookBalance.toLocaleString()} ج.م | رصيد كشف البنك: ${rec.statementEndingBalance.toLocaleString()} ج.م (فارق: ${rec.difference.toLocaleString()} ج.م)`,
            timestamp: formatDateTime(rec.createdAt),
            rawDate: rec.createdAt.toISOString(),
            status: isDiff ? "warning" : "success",
          })
        );
      }

      // Taxes
      for (const tax of taxes) {
        allItems.push(
          buildItem({
            id: `tax-${tax.id}`,
            userName: "الإقرار الضريبي",
            action: `اعتماد إقرار ضريبة القيمة المضافة (${tax.periodName})`,
            module: "الضرائب والإقرارات",
            details: `مبيعات خاضعة: ${tax.totalTaxableSales.toLocaleString()} ج.م | ضريبة محصلة: ${tax.totalSalesVat.toLocaleString()} ج.م | صافي الضريبة المستحقة: ${tax.netVatPayable.toLocaleString()} ج.م`,
            timestamp: formatDateTime(tax.createdAt),
            rawDate: tax.createdAt.toISOString(),
            status: "info",
          })
        );
      }
    }

    // 3. Scope: BLOOD_BANK
    let bbTableTruncated = false;
    if (scope === "BLOOD_BANK" || scope === "ALL") {
      const bbTake = scope === "BLOOD_BANK" ? (loadAll ? undefined : 25) : 35;
      const takeOpt: { take?: number } = bbTake !== undefined ? { take: bbTake } : {};
      const [units, donors, issuances, serologies, disposals, patientCases, crossMatches, labTests] = await Promise.all([
        prisma.bloodUnit.findMany({ where: dateFilter ? { createdAt: dateFilter } : undefined, orderBy: { createdAt: "desc" }, ...takeOpt }),
        prisma.bloodDonor.findMany({ where: dateFilter ? { createdAt: dateFilter } : undefined, orderBy: { createdAt: "desc" }, ...takeOpt }),
        prisma.bloodIssuance.findMany({ where: dateFilter ? { createdAt: dateFilter } : undefined, orderBy: { createdAt: "desc" }, ...takeOpt }),
        prisma.bloodSerologyTest.findMany({ where: dateFilter ? { testDate: dateFilter } : undefined, orderBy: { testDate: "desc" }, ...takeOpt }),
        prisma.bloodDisposalLog.findMany({ where: dateFilter ? { createdAt: dateFilter } : undefined, orderBy: { createdAt: "desc" }, ...takeOpt }),
        prisma.bloodPatientCase.findMany({ where: dateFilter ? { createdAt: dateFilter } : undefined, orderBy: { createdAt: "desc" }, ...takeOpt }).catch(() => []),
        prisma.bloodCrossMatch.findMany({ where: dateFilter ? { testDate: dateFilter } : undefined, orderBy: { testDate: "desc" }, ...takeOpt }).catch(() => []),
        prisma.bloodLabTest.findMany({ where: dateFilter ? { testDate: dateFilter } : undefined, orderBy: { testDate: "desc" }, ...takeOpt }).catch(() => []),
      ]);
      if (bbTake !== undefined) {
        bbTableTruncated = [units, donors, issuances, serologies, disposals, patientCases, crossMatches, labTests].some(
          (arr) => arr.length >= bbTake
        );
      }

      for (const u of units) {
        if (coveredBloodBankRefs.has(`bb-unit-${u.id}`)) continue;
        allItems.push(
          buildItem({
            id: `bb-unit-${u.id}`,
            userName: u.chemistName || "بنك الدم والمعامل",
            action: `استلام كيس دم فصيلة (${u.bloodGroup})`,
            module: "أرصدة الدم",
            details: `كود الكيس: ${u.bagNumber || u.barcode} | الحجم: ${u.volumeMl || 450} مل | المشتق: ${u.component} (الحالة: ${u.status})`,
            timestamp: formatDateTime(u.createdAt),
            rawDate: u.createdAt.toISOString(),
            status: u.status === "AVAILABLE" ? "success" : u.status === "EXPIRED" ? "warning" : "info",
          })
        );
      }

      for (const d of donors) {
        if (coveredBloodBankRefs.has(`bb-donor-${d.id}`)) continue;
        allItems.push(
          buildItem({
            id: `bb-donor-${d.id}`,
            userName: "قسم التبرع والاستقبال",
            action: `تسجيل متبرع جديد (${d.name})`,
            module: "المتبرعين",
            details: `المتبرع "${d.name}" (كود: ${d.donorCode}) فصيلة ${d.bloodGroup || "غير محدد"} - هاتف: ${d.phone || "بدون"}`,
            timestamp: formatDateTime(d.createdAt),
            rawDate: d.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      for (const iss of issuances) {
        if (coveredBloodBankRefs.has(`bb-iss-${iss.id}`)) continue;
        allItems.push(
          buildItem({
            id: `bb-iss-${iss.id}`,
            userName: iss.issuedBy || "قسم الصرف والعمليات",
            action: `صرف كيس دم لمريض/مستشفى`,
            module: "صرف الدم",
            details: `صرف الكيس #${iss.unitId} للمريض/الجهة "${iss.patientName || "مستشفى"}" - كود العملية: ${iss.issuanceNumber || iss.id} (${iss.financialAction})`,
            timestamp: formatDateTime(iss.issuingDate || iss.createdAt),
            rawDate: (iss.issuingDate || iss.createdAt).toISOString(),
            status: "success",
          })
        );
      }

      for (const s of serologies) {
        if (coveredBloodBankRefs.has(`bb-sero-${s.id}`)) continue;
        const isReactive = s.hiv === "POSITIVE" || s.hbsAg === "POSITIVE" || s.hcv === "POSITIVE" || s.syphilis === "POSITIVE" || s.resultStatus === "FAILED";
        allItems.push(
          buildItem({
            id: `bb-sero-${s.id}`,
            userName: s.testedBy || "معمل الفيروسات والسيرولوجي",
            action: `فحص فيروسي لكيس دم #${s.bagNumber}`,
            module: "الفحوصات المعملية",
            details: `تحليل الفيروسات (HIV: ${s.hiv} | HBV: ${s.hbsAg} | HCV: ${s.hcv} | Syphilis: ${s.syphilis}) للكيس #${s.bagNumber} - النتيجة: ${isReactive ? "إيجابي غير سليم ⚠️" : "سلبي سليم ومعتمد ✓"}`,
            timestamp: formatDateTime(s.testDate),
            rawDate: s.testDate.toISOString(),
            status: isReactive ? "error" : "success",
          })
        );
      }

      for (const disp of disposals) {
        if (coveredBloodBankRefs.has(`bb-disp-${disp.id}`)) continue;
        allItems.push(
          buildItem({
            id: `bb-disp-${disp.id}`,
            userName: disp.disposedBy || "لجنة الإتلاف والجودة",
            action: `إتلاف وإسقاط كيس دم (${disp.component})`,
            module: "الإتلاف والأمان الطبي",
            details: `إتلاف الكيس رقم #${disp.bagNumber} فصيلة ${disp.bloodGroup} قسم ${disp.department} بسبب: "${disp.reason || "منتهي الصلاحية"}"`,
            timestamp: formatDateTime(disp.disposalDate || disp.createdAt),
            rawDate: (disp.disposalDate || disp.createdAt).toISOString(),
            status: "warning",
          })
        );
      }

      for (const pc of patientCases) {
        if (coveredBloodBankRefs.has(`bb-case-${pc.id}`)) continue;
        allItems.push(
          buildItem({
            id: `bb-case-${pc.id}`,
            userName: pc.registeredBy || "استقبال بنك الدم",
            action: `حجز طلب دم مريض (${pc.caseNumber})`,
            module: "الاستقبال",
            details: `المريض "${pc.patientName}" (MRN: ${pc.medicalRecordNo || "—"}) فصيلة ${pc.bloodGroup || "—"} | المطلوب: ${pc.requestedComponent} (${pc.requestedUnits})`,
            timestamp: formatDateTime(pc.createdAt),
            rawDate: pc.createdAt.toISOString(),
            status: "info",
          })
        );
      }

      for (const xm of crossMatches) {
        if (coveredBloodBankRefs.has(`bb-xm-${xm.id}`)) continue;
        const isCompat = xm.crossMatchResult === "COMPATIBLE";
        allItems.push(
          buildItem({
            id: `bb-xm-${xm.id}`,
            userName: xm.testedBy || "قسم التوافق",
            action: `اختبار توافق كيس (#${xm.bagNumber})`,
            module: "التوافق",
            details: `توافق كيس #${xm.bagNumber} (${xm.bloodGroup}) للمريض "${xm.patientName}" — النتيجة: ${xm.crossMatchResult}`,
            timestamp: formatDateTime(xm.testDate),
            rawDate: xm.testDate.toISOString(),
            status: isCompat ? "success" : "warning",
          })
        );
      }

      for (const lt of labTests) {
        if (coveredBloodBankRefs.has(`bb-lab-${lt.id}`)) continue;
        const testParts = [
          lt.hasBloodGroupTest ? "ABO/Rh" : "",
          lt.hasCoombsDirect ? "Direct Coombs" : "",
          lt.hasCoombsIndirect ? "Indirect Coombs" : "",
          lt.hasAntibodyScreen ? "Antibody Screen" : "",
          lt.hasViralScreen ? "Viral Screen" : "",
        ].filter(Boolean).join(" + ") || "تحليل مناعي";
        allItems.push(
          buildItem({
            id: `bb-lab-${lt.id}`,
            userName: lt.testedBy || "معمل المناعة",
            action: `تحليل مناعي (${lt.testNumber})`,
            module: "تحاليل المناعة",
            details: `${testParts} للمريض "${lt.patientName}" — الفصيلة: ${lt.bloodGroup || "—"} | كومبس: ${lt.coombsDirect || "—"} / ${lt.coombsIndirect || "—"}`,
            timestamp: formatDateTime(lt.testDate),
            rawDate: lt.testDate.toISOString(),
            status: "success",
          })
        );
      }
    }

    // 4. Scope: INVENTORY
    if (scope === "INVENTORY" || scope === "ALL") {
      const [products, movements, stocktakings, warehouses] = await Promise.all([
        prisma.product.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
        prisma.stockMovement.findMany({ orderBy: { date: "desc" }, take: 40 }),
        prisma.stockTaking.findMany({ orderBy: { date: "desc" }, take: 15 }),
        prisma.warehouse.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
      ]);

      for (const p of products) {
        allItems.push(
          buildItem({
            id: `inv-prod-${p.id}`,
            userName: "مسؤول المخازن",
            action: `إضافة صنف جديد (${p.name})`,
            module: "دليل الأصناف",
            details: `كود الصنف: ${p.code || p.barcode || p.id} - سعر البيع: ${p.sellingPrice} ج.م | سعر التكلفة: ${p.costPrice} ج.م`,
            timestamp: formatDateTime(p.createdAt),
            rawDate: p.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      for (const sm of movements) {
        const typeLabel = sm.type === "IN" ? "إذن إضافة مخزني (وارد)" : sm.type === "OUT" ? "إذن صرف مخزني (منصرف)" : "إذن تحويل بين المستودعات";
        allItems.push(
          buildItem({
            id: `inv-sm-${sm.id}`,
            userName: "أمين المستودع",
            action: typeLabel,
            module: "حركة المخزون",
            details: `إذن رقم #${sm.movementNumber || sm.id} - البيان: ${sm.notes || "حركة بضائع"} (القيمة: ${sm.totalValue.toLocaleString()} ج.م)`,
            timestamp: formatDateTime(sm.date),
            rawDate: sm.date.toISOString(),
            status: sm.type === "IN" ? "success" : "info",
          })
        );
      }

      for (const st of stocktakings) {
        allItems.push(
          buildItem({
            id: `inv-st-${st.id}`,
            userName: "لجنة الجرد المخزني",
            action: `دورة جرد مخزني (#${st.takingNumber})`,
            module: "الجرد والتسويات",
            details: `جرد مستودع #${st.warehouseId} - الحالة: ${st.status} - فارق القيمة: ${st.totalDifferenceValue.toLocaleString()} ج.م`,
            timestamp: formatDateTime(st.date),
            rawDate: st.date.toISOString(),
            status: "info",
          })
        );
      }

      for (const w of warehouses) {
        allItems.push(
          buildItem({
            id: `inv-wh-${w.id}`,
            userName: "إدارة المستودعات",
            action: `إنشاء مستودع (${w.name})`,
            module: "المستودعات",
            details: `مستودع: ${w.name} (كود: ${w.code || w.id}) - الموقع: ${w.location || "رئيسي"}`,
            timestamp: formatDateTime(w.createdAt),
            rawDate: w.createdAt.toISOString(),
            status: "success",
          })
        );
      }
    }

    // 5. Scope: SALES
    if (scope === "SALES" || scope === "ALL") {
      const [invoices, payments, customers, shifts] = await Promise.all([
        prisma.saleInvoice.findMany({ include: { customer: true }, orderBy: { date: "desc" }, take: 40 }),
        prisma.customerPayment.findMany({ include: { customer: true }, orderBy: { paymentDate: "desc" }, take: 30 }),
        prisma.customer.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
        prisma.posShift.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
      ]);

      for (const inv of invoices) {
        allItems.push(
          buildItem({
            id: `sal-inv-${inv.id}`,
            userName: inv.cashierName || "كاشير المبيعات",
            action: `فاتورة بيع رقم #${inv.invoiceNumber}`,
            module: "المبيعات وPOS",
            details: `فاتورة للعميل "${inv.customer?.name || inv.customerName || "عميل نقدي"}" بمبلغ إجمالي ${inv.grandTotal.toLocaleString()} ج.م (الحالة: ${inv.status})`,
            timestamp: formatDateTime(inv.date),
            rawDate: inv.date.toISOString(),
            status: inv.status === "PAID" ? "success" : "info",
          })
        );
      }

      for (const pay of payments) {
        allItems.push(
          buildItem({
            id: `sal-pay-${pay.id}`,
            userName: pay.cashierName || "تحصيل المبيعات",
            action: `سداد دفعة من العميل (${pay.customer?.name || "عميل"})`,
            module: "التحصيلات والمدفوعات",
            details: `تحصيل مبلغ ${pay.amount.toLocaleString()} ج.م طريقة الدفع: "${pay.paymentMethod || "نقدي"}" - إيصال #${pay.paymentNumber || pay.id}`,
            timestamp: formatDateTime(pay.paymentDate),
            rawDate: pay.paymentDate.toISOString(),
            status: "success",
          })
        );
      }

      for (const cust of customers) {
        allItems.push(
          buildItem({
            id: `sal-cust-${cust.id}`,
            userName: "شؤون العملاء",
            action: `تسجيل عميل جديد (${cust.name})`,
            module: "سجل العملاء",
            details: `العميل "${cust.name}" - هاتف: ${cust.phone || "غير مسجل"} - حد الائتمان: ${cust.creditLimit?.toLocaleString() || 0} ج.م`,
            timestamp: formatDateTime(cust.createdAt),
            rawDate: cust.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      for (const sh of shifts) {
        const isClosed = sh.status === "CLOSED";
        allItems.push(
          buildItem({
            id: `sal-sh-${sh.id}`,
            userName: sh.cashierName || "نظام نقاط البيع",
            action: isClosed ? `إغلاق وردية كاشير (${sh.shiftNumber})` : `فتح وردية كاشير (${sh.shiftNumber})`,
            module: "ورديات البيع (POS)",
            details: `وردية #${sh.shiftNumber} - رصيد الافتتاح: ${sh.startCash.toLocaleString()} ج.م ${isClosed ? `| رصيد الإغلاق: ${(sh.endCash || 0).toLocaleString()} ج.م | إجمالي المبيعات: ${sh.totalSales.toLocaleString()} ج.م` : ""}`,
            timestamp: formatDateTime(sh.endTime || sh.startTime || sh.createdAt),
            rawDate: (sh.endTime || sh.startTime || sh.createdAt).toISOString(),
            status: isClosed ? "success" : "info",
          })
        );
      }
    }

    // 6. Scope: HR
    if (scope === "HR") {
      const [employees, attendances, leaves, loans, penalties, grants] = await Promise.all([
        prisma.employee.findMany({ include: { department: true }, orderBy: { createdAt: "desc" }, take: 25 }),
        prisma.attendance.findMany({ include: { employee: true }, orderBy: { date: "desc" }, take: 30 }),
        prisma.leaveRequest.findMany({ include: { employee: true }, orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.loan.findMany({ include: { employee: true }, orderBy: { createdAt: "desc" }, take: 15 }),
        prisma.disciplinaryPenalty.findMany({ include: { employee: true }, orderBy: { createdAt: "desc" }, take: 15 }),
        prisma.seasonalGrant.findMany({ include: { employee: true }, orderBy: { createdAt: "desc" }, take: 15 }),
      ]);

      for (const emp of employees) {
        allItems.push(
          buildItem({
            id: `hr-emp-${emp.id}`,
            userName: "مسؤول الموارد البشرية",
            action: "إضافة وتعيين موظف",
            module: "شؤون الموظفين",
            details: `الموظف "${emp.name}" (كود: ${emp.code || emp.id}) في قسم "${emp.department?.name || "عام"}" براتب ${emp.basicSalary.toLocaleString()} ج.م`,
            timestamp: formatDateTime(emp.createdAt),
            rawDate: emp.createdAt.toISOString(),
            status: "success",
          })
        );
      }

      for (const att of attendances) {
        const isLate = att.status === "LATE";
        allItems.push(
          buildItem({
            id: `hr-att-${att.id}`,
            userName: att.employee?.name || "موظف",
            action: isLate ? "تسجيل حضور (متأخر)" : "تسجيل حضور وانصراف",
            module: "الحضور والورديات",
            details: `تسجيل حضور ليوم ${formatCairoDate(att.date)} - دخول: ${att.checkIn ? formatCairoTime(att.checkIn) : "مسجل"}`,
            timestamp: formatDateTime(att.checkIn || att.date),
            rawDate: new Date(att.checkIn || att.date).toISOString(),
            status: isLate ? "warning" : "success",
          })
        );
      }

      for (const l of leaves) {
        allItems.push(
          buildItem({
            id: `hr-leave-${l.id}`,
            userName: l.employee?.name || "موظف",
            action: `طلب إجازة (${l.type})`,
            module: "الإجازات",
            details: `إجازة من ${formatCairoDate(l.startDate)} إلى ${formatCairoDate(l.endDate)} - الحالة: ${l.status}`,
            timestamp: formatDateTime(l.createdAt),
            rawDate: l.createdAt.toISOString(),
            status: l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "error" : "warning",
          })
        );
      }
    }

    // 7. Scope: CARS (Luxury Car Showroom & Deals)
    if (scope === "CARS" || scope === "ALL") {
      try {
        const [carDeals, carVehicles, carProts, carWarrs, carInss, carTxs]: any = await Promise.all([
          prisma.$queryRawUnsafe(`SELECT * FROM CarSalesDeal ORDER BY createdAt DESC LIMIT 30`).catch(() => []),
          prisma.$queryRawUnsafe(`SELECT * FROM CarVehicle ORDER BY createdAt DESC LIMIT 25`).catch(() => []),
          prisma.$queryRawUnsafe(`SELECT * FROM CarProtectionService ORDER BY createdAt DESC LIMIT 20`).catch(() => []),
          prisma.$queryRawUnsafe(`SELECT * FROM CarWarrantyService ORDER BY createdAt DESC LIMIT 20`).catch(() => []),
          prisma.$queryRawUnsafe(`SELECT * FROM CarInsuranceService ORDER BY createdAt DESC LIMIT 20`).catch(() => []),
          prisma.$queryRawUnsafe(`SELECT * FROM CarFinancialTransaction ORDER BY createdAt DESC LIMIT 25`).catch(() => []),
        ]);

        for (const deal of carDeals) {
          allItems.push(
            buildItem({
              id: `car-deal-${deal.id}`,
              userName: deal.salesPersonName || "مسؤول المبيعات",
              action: `عقد بيع سيارة (#${deal.dealNumber || deal.id})`,
              module: "عقود مبيعات السيارات",
              details: `بيع للعميل "${deal.clientName}" - سيارة: ${deal.carBrand || ""} ${deal.carModel || ""} (شاسيه: ${deal.carVin}) بمبلغ ${Number(deal.totalDealAmount || 0).toLocaleString()} ج.م - عمولة المندوب: ${Number(deal.salesPersonCommission || 0).toLocaleString()} ج.م`,
              timestamp: formatDateTime(deal.dealDate || deal.createdAt),
              rawDate: new Date(deal.dealDate || deal.createdAt).toISOString(),
              status: "success",
            })
          );
        }

        for (const v of carVehicles) {
          allItems.push(
            buildItem({
              id: `car-veh-${v.id}`,
              userName: "مدير المخزون والمعرض",
              action: `إدخال سيارة للمخزون (${v.brand} ${v.model})`,
              module: "مخزون السيارات",
              details: `شاسيه VIN: ${v.vin} - سنة الصنع: ${v.year} - المنشأ: ${v.originCountry} - السعر المطلوب: ${Number(v.sellingPriceEGP || 0).toLocaleString()} ج.م (الحالة: ${v.status})`,
              timestamp: formatDateTime(v.createdAt),
              rawDate: new Date(v.createdAt).toISOString(),
              status: v.status === "SOLD" ? "info" : "success",
            })
          );
        }

        for (const p of carProts) {
          allItems.push(
            buildItem({
              id: `car-prot-${p.id}`,
              userName: p.salesPerson || "مسؤول المبيعات",
              action: `خدمة بروتكشن PPF (${p.serviceCode})`,
              module: "خدمات الحماية والنانو",
              details: `العميل: ${p.clientName} - الشركة: ${p.protectionCompany} - سعر العميل: ${Number(p.customerPrice || 0).toLocaleString()} ج.م - صافي ربح المعرض: ${Number(p.showroomProfit || 0).toLocaleString()} ج.م`,
              timestamp: formatDateTime(p.createdAt),
              rawDate: new Date(p.createdAt).toISOString(),
              status: "success",
            })
          );
        }

        for (const w of carWarrs) {
          allItems.push(
            buildItem({
              id: `car-warr-${w.id}`,
              userName: w.salesPerson || "مسؤول المبيعات",
              action: `وثيقة ضمان ممتد (${w.warrantyCode})`,
              module: "الضمان الممتد",
              details: `العميل: ${w.clientName} - الشركة: ${w.warrantyCompany} - مدة: ${w.durationYears} - قيمة: ${Number(w.warrantyValue || 0).toLocaleString()} ج.م - عمولة الـ 14%: ${Number(w.commissionTotal || 0).toLocaleString()} ج.م`,
              timestamp: formatDateTime(w.createdAt),
              rawDate: new Date(w.createdAt).toISOString(),
              status: "success",
            })
          );
        }

        for (const ins of carInss) {
          allItems.push(
            buildItem({
              id: `car-ins-${ins.id}`,
              userName: ins.salesPerson || "مسؤول المبيعات",
              action: `وثيقة تأمين سيارة (${ins.insuranceCode})`,
              module: "تأمين السيارات",
              details: `العميل: ${ins.clientName} - شركة التأمين: ${ins.insuranceCompany} - قسط التأمين: ${Number(ins.totalPremium || 0).toLocaleString()} ج.م - حصة المعرض (17%): ${Number(ins.showroomGrossCommission || 0).toLocaleString()} ج.م`,
              timestamp: formatDateTime(ins.createdAt),
              rawDate: new Date(ins.createdAt).toISOString(),
              status: "success",
            })
          );
        }

        for (const tx of carTxs) {
          allItems.push(
            buildItem({
              id: `car-tx-${tx.id}`,
              userName: "الإدارة المالية للمعرض",
              action: `حركة خزينة/بنك (#${tx.txNumber})`,
              module: "الخزائن والبنوك",
              details: `حساب #${tx.accountId} - نوع الحركة: ${tx.type} - المبلغ: ${Number(tx.amount || 0).toLocaleString()} ${tx.currency} (ما يعادل ${Number(tx.amountEGP || 0).toLocaleString()} ج.م)`,
              timestamp: formatDateTime(tx.txDate || tx.createdAt),
              rawDate: new Date(tx.txDate || tx.createdAt).toISOString(),
              status: tx.type === "INCOME" || tx.type === "DEPOSIT" ? "success" : "warning",
            })
          );
        }
      } catch (err) {
        console.warn("Audit logs CARS fetch note:", err);
      }
    }

    // Sort all records chronologically (newest first)
    allItems.sort((a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime());

    // Stats calculations
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const todayEvents = allItems.filter(
      (item) => new Date(item.rawDate).getTime() >= startOfToday.getTime()
    ).length;

    const criticalCount = allItems.filter(
      (item) => item.status === "error" || item.status === "warning"
    ).length;

    const lastActivityTime = allItems.length > 0 ? allItems[0].relativeTime : "لا يوجد نشاط مؤخراً";

    const hasMore = !loadAll && (totalAuditCount > auditLogs.length || bbTableTruncated);

    return {
      success: true,
      logs: allItems,
      hasMore,
      stats: {
        totalEvents: Math.max(allItems.length, totalAuditCount),
        todayEvents,
        criticalCount,
        lastActivityTime,
      },
    };
  } catch (error: any) {
    console.error("getUniversalAuditLogsAction error:", error);
    return {
      success: false,
      logs: [],
      stats: {
        totalEvents: 0,
        todayEvents: 0,
        criticalCount: 0,
        lastActivityTime: "غير متاح",
      },
    };
  }
}
