"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from "react";
import { AR_TO_EN_DICTIONARY, translateArabicText } from "./bloodBankTranslations";

export type BloodBankLanguage = "ar" | "en";

export interface BloodBankLanguageContextType {
  language: BloodBankLanguage;
  setLanguage: (lang: BloodBankLanguage) => void;
  toggleLanguage: () => void;
  isEn: boolean;
  isRtl: boolean;
  dir: "rtl" | "ltr";
  t: (key: string, fallback?: string) => string;
  tx: (ar: string, en: string) => string;
  formatComponent: (component: string) => string;
  formatStatus: (status: string) => string;
  formatBloodGroup: (bg: string) => string;
  formatDate: (d: any) => string;
  formatDateTime: (d: any) => string;
  translateText: (text: string) => string;
}

const translations: Record<BloodBankLanguage, Record<string, string>> = {
  ar: {
    // Brand & System
    brandName: "بنك الدم المركزي",
    brandSubtitle: "HAM Blood Bank",
    systemTitle: "نظام إدارة بنك الدم المركزي (Blood Bank ERP)",
    systemSubtitle: "لوحة التحكم المركزية، مراقبة المخزون اللحظي، الفصائل والمشتقات، وأذونات الصرف والمبيعات",
    systemChecking: "جارٍ التحقق من صلاحيات نظام بنك الدم...",

    // Language Toggle
    switchLangLabel: "English",
    langNameAr: "العربية",
    langNameEn: "English",

    // Navigation Sections
    navOverview: "الرصد ولوحة التحكم",
    navPatients: "الاستقبال وشؤون المرضى",
    navLabs: "المعامل وفصل المشتقات",
    navLogistics: "حركة المخزون والتوزيع",
    navQuality: "الرقابة والتتبع والجودة",
    navSystem: "إدارة المنظومة والأمان",

    // Navigation Items
    navDashboard: "لوحة التحكم والرصيد الحي",
    navSafety: "تنبيهات الصلاحية والأمان",
    navRegistration: "تسجيل واستقبال الحالات",
    navDonors: "سجل المتبرعين الداخليين",
    navSerology: "الفحوصات والسيرولوجي",
    navPlatelets: "تبرع الصفائح والمواعيد",
    navLabTests: "تحاليل بنك الدم والمناعة",
    navComponents: "قسم المشتقات وفصل الدم",
    navCompatibility: "التوافق وحجز الأكياس",
    navInflow: "التوريد والاستلام الخارجي",
    navIssuing: "صرف ومبيعات الدم والعمليات",
    navShipping: "شحن وتوزيع المستشفيات",
    navStore: "مخزن مستلزمات التشغيل",
    navTracking: "تتبع مسار الكيس بالباركود",
    navDisposal: "الإتلاف والإسقاط الطبي",
    navReports: "التقارير الشاملة والإحصائيات",
    navShifts: "جدول الشيفتات والمناوبات",
    navUsers: "موظفي بنك الدم والصلاحيات",
    navAudit: "سجل النشاطات والأحداث",
    navBackup: "النسخ الاحتياطي والأمان",
    navLicense: "ترخيص وتمديد المنظومة",

    // Badges
    badgeMonitoring: "مراقبة",
    badgeReception: "استقبال",
    badge4Tests: "4 تحاليل",
    badgeBloodTests: "فصائل وكومبس",
    badgeComponents: "مشتقات",
    badgeMatch: "تطابق",
    badgeInflow: "وارد",
    badgeIssue: "صرف",
    badgeHospitals: "مستشفيات",
    badgeStore: "مستلزمات",
    badgeTrack: "تتبع",
    badgeShifts: "للجميع",
    badgeStaff: "طاقم العمل",
    badgeAudit: "رقابة",

    // User Roles
    roleDev: "المطور العام",
    roleAdmin: "المدير العام",
    roleBloodAdmin: "مدير بنك الدم",
    roleChemist: "أخصائي بنك الدم",

    // Bottom Navigation Actions
    btnContactDev: "تواصل مع المطور (م/ محمود)",
    btnLogout: "تسجيل الخروج",
    btnLogoutLogging: "جاري الخروج...",
    btnBackHome: "العودة للرئيسية",
    btnMenu: "القائمة",
    confirmLogout: "هل أنت متأكد من رغبتك في تسجيل الخروج من منظومة بنك الدم؟",

    // Top Action Buttons
    btnIssueSell: "صرف / بيع كيس",
    btnInflow: "توريد واستلام",
    btnRegisterDonor: "تسجيل متبرع",
    btnPrintBarcode: "طباعة باركود",
    btnRefresh: "تحديث البيانات",
    btnSampleData: "بيانات تجريبية",
    btnMatrixView: "مصفوفة الفصائل المتاحة",
    btnBatchRelease: "إفراج تشغيلة",
    btnResetAll: "تفريغ وتصفير بنك الدم",

    // Statistics Cards
    statTotalUnits: "إجمالي أكياس المخزون",
    statAvailableUnits: "المتاح بالثلاجات",
    statReservedUnits: "محجوز لحالات مرضية",
    statQuarantinedUnits: "قيد الفحص المخبري",
    statDiscardedUnits: "تالف ومسقط طبياً",
    statTodayInflow: "وارد اليوم",
    statTodayIssuance: "المنصرف للمرضى",
    statExpiredUnits: "منتهي الصلاحية",
    statNearExpiry: "مقاربة الانتهاء (إنذار ذكي)",
    statTotalDonors: "المتبرعين المسجلين",
    statPendingCases: "حالات بانتظار الصرف",

    // Table Columns
    colBagNumber: "رقم الكيس",
    colLineNo: "رقم التيوب (Line No)",
    colBarcode: "الباركود",
    colBloodGroup: "الفصيلة",
    colComponent: "المشتق (Component)",
    colVolume: "الحجم (مل)",
    colStatus: "الحالة",
    colStorage: "مكان الحفظ",
    colReceivedDate: "تاريخ السحب",
    colExpiryDate: "الصلاحية والانتهاء",
    colChemist: "المسؤول / الأخصائي",
    colSupplier: "المصدر / المورد",
    colActions: "الإجراءات",
    colViralStatus: "الفحص السيرولوجي",

    // Unit Statuses
    statusAvailable: "متاح للصرف",
    statusReserved: "محجوز لمريض",
    statusIssued: "تم الصرف",
    statusDiscarded: "تالف / معدم",
    statusQuarantined: "قيد الفحص (حجر صحي)",

    // Components
    compPackedSagM: "كرات دم حمراء (SAGM)",
    compPackedCpda: "كرات دم حمراء (CPDA)",
    compPackedFilter: "كرات دم حمراء مفلترة",
    compPackedIrradiated: "كرات دم حمراء مشععة",
    compFFP: "بلازما طازجة مجمدة (FFP)",
    compFP: "بلازما مجمدة (FP)",
    compPlatelets: "صفائح دموية (Platelets)",
    compCRYO: "راسب بارد (CRYO)",
    compCSP: "بلازما مستنفدة الكريو (CSP)",
    compWholeBlood: "دم كامل خام (Whole Blood)",

    // Common Actions
    actionIssue: "صرف / بيع",
    actionReserve: "حجز",
    actionDiscard: "إعدام",
    actionEdit: "تعديل",
    actionDelete: "حذف",
    actionPrintBarcode: "باركود",
    actionSafetyCert: "شهادة أمان",
    actionCancel: "إلغاء",
    actionSave: "حفظ التعديلات",
    actionClose: "إغلاق",
    actionConfirm: "تأكيد",
    actionSearch: "بحث...",
    actionFilter: "تصفية",
    actionResetFilter: "إلغاء التصفية (عرض الكل)",
    actionSelectBag: "اختر كيس دم",
    actionExportExcel: "تصدير إكسيل",
    actionPrint: "طباعة",

    // Filter Placeholders
    filterAllGroups: "جميع الفصائل",
    filterAllComponents: "جميع المشتقات",
    filterAllStatuses: "جميع الحالات",
    filterSearchPlaceholder: "🔍 بحث برقم الكيس، الباركود، المورد، أو التيوب...",

    // General Words
    yes: "نعم",
    no: "لا",
    unit: "كيس",
    units: "أكياس",
    ml: "مل",
    safe: "آمن وسليم",
    danger: "تحذير / خطر",
    notes: "ملاحظات",
    price: "السعر",
    patient: "المريض",
    donor: "المتبرع",
    hospital: "المستشفى",
    noData: "لا توجد أكياس دم مطابقة للبحث أو الفلتر المختار",
    loading: "جاري التحميل...",
  },
  en: {
    // Brand & System
    brandName: "Central Blood Bank",
    brandSubtitle: "HAM Blood Bank ERP",
    systemTitle: "Central Blood Bank Management System (Blood Bank ERP)",
    systemSubtitle: "Central Dashboard, Real-time Stock, ABO/Rh Components, Issuance & Sales",
    systemChecking: "Verifying blood bank access permissions...",

    // Language Toggle
    switchLangLabel: "العربية",
    langNameAr: "Arabic",
    langNameEn: "English",

    // Navigation Sections
    navOverview: "Overview & Dashboard",
    navPatients: "Reception & Patients",
    navLabs: "Laboratories & Processing",
    navLogistics: "Inventory & Logistics",
    navQuality: "Quality & Tracking",
    navSystem: "System Administration",

    // Navigation Items
    navDashboard: "Live Dashboard & Stock",
    navSafety: "Expiry & Safety Alerts",
    navRegistration: "Patient Cases & Requests",
    navDonors: "Internal Donors Registry",
    navSerology: "Virology & Serology Lab",
    navPlatelets: "Platelet Apheresis & Scheduling",
    navLabTests: "Blood Bank & Immuno Lab",
    navComponents: "Blood Fractionation & Processing",
    navCompatibility: "Cross-Match & Reservation",
    navInflow: "External Inflow & Receiving",
    navIssuing: "Blood Issuance & Surgery Sales",
    navShipping: "Hospital Shipping & Logistics",
    navStore: "Consumables & Tools Store",
    navTracking: "Barcode Lifecycle Tracking",
    navDisposal: "Medical Disposal & Waste",
    navReports: "Comprehensive Reports & Analytics",
    navShifts: "Shifts & Leave Schedule",
    navUsers: "Staff & Permissions",
    navAudit: "Audit Log & Events",
    navBackup: "Backup & Data Safety",
    navLicense: "System Licensing & Renewal",

    // Badges
    badgeMonitoring: "Live",
    badgeReception: "Admissions",
    badge4Tests: "4 Tests",
    badgeBloodTests: "ABO & Coombs",
    badgeComponents: "Fraction",
    badgeMatch: "Cross-match",
    badgeInflow: "Inbound",
    badgeIssue: "Outbound",
    badgeHospitals: "Hospitals",
    badgeStore: "Store",
    badgeTrack: "Trace",
    badgeShifts: "All Staff",
    badgeStaff: "Staff",
    badgeAudit: "Audit",

    // User Roles
    roleDev: "Lead Developer",
    roleAdmin: "General Administrator",
    roleBloodAdmin: "Blood Bank Director",
    roleChemist: "Blood Bank Specialist",

    // Bottom Navigation Actions
    btnContactDev: "Contact Developer (Eng. Mahmoud)",
    btnLogout: "Sign Out",
    btnLogoutLogging: "Signing out...",
    btnBackHome: "Back to Home",
    btnMenu: "Menu",
    confirmLogout: "Are you sure you want to sign out of the Blood Bank system?",

    // Top Action Buttons
    btnIssueSell: "Issue / Sell Blood",
    btnInflow: "Receive Inbound",
    btnRegisterDonor: "Register Donor",
    btnPrintBarcode: "Print Barcode",
    btnRefresh: "Refresh Data",
    btnSampleData: "Sample Data",
    btnMatrixView: "Available Units Matrix",
    btnBatchRelease: "Batch Release",
    btnResetAll: "Reset & Clear System",

    // Statistics Cards
    statTotalUnits: "Total Inventory Bags",
    statAvailableUnits: "Available in Refrigerators",
    statReservedUnits: "Reserved for Patients",
    statQuarantinedUnits: "Quarantined (Testing)",
    statDiscardedUnits: "Medically Discarded",
    statTodayInflow: "Today's Inflow",
    statTodayIssuance: "Issued to Patients",
    statExpiredUnits: "Expired Bags",
    statNearExpiry: "Near Expiry (Smart Alert)",
    statTotalDonors: "Registered Donors",
    statPendingCases: "Pending Patient Cases",

    // Table Columns
    colBagNumber: "Bag Number",
    colLineNo: "Tube (Line No)",
    colBarcode: "Barcode",
    colBloodGroup: "Blood Group",
    colComponent: "Component",
    colVolume: "Volume (ml)",
    colStatus: "Status",
    colStorage: "Storage Location",
    colReceivedDate: "Collection Date",
    colExpiryDate: "Expiry & Validity",
    colChemist: "Chemist / Specialist",
    colSupplier: "Source / Supplier",
    colActions: "Actions",
    colViralStatus: "Viral Screening",

    // Unit Statuses
    statusAvailable: "Available for Issue",
    statusReserved: "Reserved for Patient",
    statusIssued: "Issued",
    statusDiscarded: "Discarded / Waste",
    statusQuarantined: "Quarantined (Testing)",

    // Components
    compPackedSagM: "Packed RBCs (SAGM)",
    compPackedCpda: "Packed RBCs (CPDA)",
    compPackedFilter: "Filtered RBCs (Leukoreduced)",
    compPackedIrradiated: "Irradiated Packed RBCs",
    compFFP: "Fresh Frozen Plasma (FFP)",
    compFP: "Frozen Plasma (FP)",
    compPlatelets: "Platelets Concentrate",
    compCRYO: "Cryoprecipitate (CRYO)",
    compCSP: "Cryo-Poor Plasma (CSP)",
    compWholeBlood: "Whole Blood",

    // Common Actions
    actionIssue: "Issue / Sell",
    actionReserve: "Reserve",
    actionDiscard: "Discard",
    actionEdit: "Edit",
    actionDelete: "Delete",
    actionPrintBarcode: "Barcode",
    actionSafetyCert: "Safety Cert",
    actionCancel: "Cancel",
    actionSave: "Save Changes",
    actionClose: "Close",
    actionConfirm: "Confirm",
    actionSearch: "Search...",
    actionFilter: "Filter",
    actionResetFilter: "Clear Filter (Show All)",
    actionSelectBag: "Select Blood Bag",
    actionExportExcel: "Export Excel",
    actionPrint: "Print",

    // Filter Placeholders
    filterAllGroups: "All Blood Groups",
    filterAllComponents: "All Components",
    filterAllStatuses: "All Statuses",
    filterSearchPlaceholder: "🔍 Search by bag number, barcode, line no, or supplier...",

    // General Words
    yes: "Yes",
    no: "No",
    unit: "Bag",
    units: "Bags",
    ml: "ml",
    safe: "Safe & Non-Reactive",
    danger: "Warning / Biohazard",
    notes: "Notes",
    price: "Price",
    patient: "Patient",
    donor: "Donor",
    hospital: "Hospital",
    noData: "No blood bags match the search or selected filter",
    loading: "Loading...",
  },
};

const BloodBankLanguageContext = createContext<BloodBankLanguageContextType | undefined>(undefined);

export function BloodBankLanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<BloodBankLanguage>("ar");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("blood_bank_lang") as BloodBankLanguage;
      if (saved === "ar" || saved === "en") {
        setLanguageState(saved);
      }
    } catch {}
  }, []);

  const setLanguage = (lang: BloodBankLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem("blood_bank_lang", lang);
      window.dispatchEvent(new CustomEvent("bloodBankLanguageChange", { detail: lang }));
    } catch {}
  };

  const toggleLanguage = () => {
    const nextLang: BloodBankLanguage = language === "ar" ? "en" : "ar";
    setLanguage(nextLang);
  };

  const isEn = language === "en";
  const isRtl = language === "ar";
  const dir: "rtl" | "ltr" = isRtl ? "rtl" : "ltr";

  const t = (key: string, fallback?: string): string => {
    const dict = translations[language];
    if (dict && dict[key]) {
      return dict[key];
    }
    if (translations.ar[key]) {
      return translations.ar[key];
    }
    return fallback || key;
  };

  const tx = (ar: string, en: string): string => {
    return isEn ? en : ar;
  };

  const formatComponent = (component: string): string => {
    if (!component) return "";
    // إذا كان الطلب يحتوي على عدة مشتقات مدمجة مفصولة بـ (+)
    if (component.includes("+")) {
      return component
        .split("+")
        .map((p) => {
          const trimmed = p.trim();
          const match = trimmed.match(/^(.*?)(?:\s*\((\d+)\s*(?:كيس|أكياس|Bags?|Units?)?\))?$/i);
          if (match && match[2]) {
            return `${formatComponent(match[1])} (${match[2]} ${isEn ? "Bags" : "أكياس"})`;
          }
          return formatComponent(trimmed);
        })
        .join(" + ");
    }
    const lower = component.toLowerCase().trim();

    // 0. Specialized Modified & Aliquoted Components
    if (lower.includes("irradiated") && (lower.includes("filter") || lower.includes("مفلتر"))) {
      return isEn ? "Irradiated, Filtered PRBCs" : "كرات حمراء مفلترة ومشععة";
    }
    if ((lower.includes("irradiated") || lower.includes("مشع")) && (lower.includes("plt") || lower.includes("platelet") || lower.includes("صفائح"))) {
      return isEn ? "Irradiated Platelets" : "صفائح دموية مشععة";
    }
    if (lower.includes("washed") || lower.includes("مغسول")) {
      return isEn ? "Washed PRBCs" : "كرات حمراء مغسولة";
    }
    if (lower.includes("aliquot") || lower.includes("قربة صغيرة") || lower.includes("مقسم")) {
      return component.trim();
    }

    // 1. Specific RBC types
    if (lower.includes("sagm") || lower.includes("sag-m") || lower.includes("sagm1")) {
      return "PRBCS SagM";
    }
    if (lower.includes("cpda")) {
      return "PRBCS CPDA";
    }
    if (lower.includes("filter") || lower.includes("مفلتر")) {
      return isEn ? "Filtered PRBCs" : "كرات حمراء مفلترة";
    }
    if (lower.includes("irradiated") || lower.includes("مشع")) {
      return isEn ? "Irradiated PRBCs" : "كرات حمراء مشععة";
    }
    if (lower.includes("packed") || lower.includes("rbc") || lower.includes("مكدسة") || lower.includes("حمراء")) {
      return "PRBCS SagM";
    }

    // 2. Cryo & CSP (check before general plasma)
    if (lower.includes("cryo-poor") || lower.includes("cryo poor") || lower.includes("csp") || lower.includes("مروقة")) {
      return "CSP";
    }
    if (lower.includes("cryo") || lower.includes("كرايو") || lower.includes("راسب بارد")) {
      return "CRYO";
    }

    // 3. FFP & Plasma
    if (lower.includes("ffp") || lower.includes("fresh frozen") || lower.includes("طازجة مجمدة")) {
      return "FFP";
    }
    if (lower.includes("fp") || lower.includes("بلازما")) {
      return "FP";
    }

    // 4. Platelets
    if (lower.includes("plt") || lower.includes("platelet") || lower.includes("صفائح")) {
      return "PLT";
    }

    // 5. Whole Blood
    if (lower.includes("whole") || lower.includes("كامل")) {
      return "Whole Blood";
    }

    return component.trim();
  };

  const formatStatus = (status: string): string => {
    switch (status) {
      case "AVAILABLE":
        return t("statusAvailable", "متاح للصرف");
      case "RESERVED":
        return t("statusReserved", "محجوز لمريض");
      case "ISSUED":
        return t("statusIssued", "تم الصرف");
      case "DISCARDED":
        return t("statusDiscarded", "تالف / معدم");
      case "QUARANTINED":
        return t("statusQuarantined", "قيد الفحص (حجر صحي)");
      case "PENDING_SEROLOGY":
        return t("statusPendingSerology", "⏳ بانتظار السيرولوجي");
      case "READY_FOR_ISSUING":
        return t("statusReadyForIssuing", "✅ جاهز للإصدار");
      case "EXPIRED":
        return t("statusExpired", "منتهي الصلاحية");
      default:
        return status;
    }
  };

  const formatBloodGroup = (bg: string): string => {
    return bg || "—";
  };

  const formatDate = (d: any): string => {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleDateString(isEn ? "en-US" : "ar-EG");
    } catch {
      return "—";
    }
  };

  const formatDateTime = (d: any): string => {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleString(isEn ? "en-US" : "ar-EG");
    } catch {
      return "—";
    }
  };

  const translateText = (text: string): string => {
    if (!isEn) return text;
    return translateArabicText(text);
  };

  // Sync html dir & lang attributes
  useEffect(() => {
    if (typeof window !== "undefined") {
      document.documentElement.dir = dir;
      document.documentElement.lang = language;
    }
  }, [dir, language]);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Deep DOM Auto-Translation Engine:
  // When language is "en", instantly intercepts all Arabic text nodes,
  // placeholders, select options, and tooltips across all tabs, modals,
  // and portals, and translates them!
  // When switched back to "ar", restores them smoothly.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!isEn) {
      // If switched back to Arabic, restore stored text
      document.querySelectorAll("[data-bb-orig-text]").forEach((el) => {
        el.textContent = el.getAttribute("data-bb-orig-text");
        el.removeAttribute("data-bb-orig-text");
      });
      document.querySelectorAll("[data-bb-orig-ph]").forEach((el) => {
        (el as HTMLInputElement).placeholder = el.getAttribute("data-bb-orig-ph") || "";
        el.removeAttribute("data-bb-orig-ph");
      });
      document.querySelectorAll("[data-bb-orig-title]").forEach((el) => {
        (el as HTMLElement).title = el.getAttribute("data-bb-orig-title") || "";
        el.removeAttribute("data-bb-orig-title");
      });
      return;
    }

    const arabicRegex = /[\u0600-\u06FF]/;

    const translateNode = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue;
        if (val && arabicRegex.test(val)) {
          const parent = node.parentElement;
          if (parent && !parent.hasAttribute("data-bb-orig-text")) {
            parent.setAttribute("data-bb-orig-text", parent.textContent || "");
          }
          const translated = translateArabicText(val);
          if (translated !== val) {
            node.nodeValue = translated;
          }
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;

        // Translate inputs / textareas placeholder
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          if (el.placeholder && arabicRegex.test(el.placeholder)) {
            if (!el.hasAttribute("data-bb-orig-ph")) {
              el.setAttribute("data-bb-orig-ph", el.placeholder);
            }
            el.placeholder = translateArabicText(el.placeholder);
          }
        }

        // Translate select options
        if (el instanceof HTMLSelectElement) {
          Array.from(el.options).forEach((opt) => {
            if (opt.text && arabicRegex.test(opt.text)) {
              if (!opt.hasAttribute("data-bb-orig-text")) {
                opt.setAttribute("data-bb-orig-text", opt.text);
              }
              opt.text = translateArabicText(opt.text);
            }
          });
        }

        // Translate title attribute
        if (el.title && arabicRegex.test(el.title)) {
          if (!el.hasAttribute("data-bb-orig-title")) {
            el.setAttribute("data-bb-orig-title", el.title);
          }
          el.title = translateArabicText(el.title);
        }

        // Recurse children
        el.childNodes.forEach(translateNode);
      }
    };

    const targetRoot = document.body;
    translateNode(targetRoot);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList") {
          m.addedNodes.forEach(translateNode);
        } else if (m.type === "characterData") {
          const val = m.target.nodeValue;
          if (val && arabicRegex.test(val)) {
            const translated = translateArabicText(val);
            if (translated !== val) {
              m.target.nodeValue = translated;
            }
          }
        }
      }
    });

    observer.observe(targetRoot, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [isEn]);

  const contextValue = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      isEn,
      isRtl,
      dir,
      t,
      tx,
      formatComponent,
      formatStatus,
      formatBloodGroup,
      formatDate,
      formatDateTime,
      translateText,
    }),
    [language, isEn, isRtl, dir]
  );

  return (
    <BloodBankLanguageContext.Provider value={contextValue}>
      {children}
    </BloodBankLanguageContext.Provider>
  );
}

export function useBloodBankLanguage(): BloodBankLanguageContextType {
  const context = useContext(BloodBankLanguageContext);
  if (!context) {
    return {
      language: "ar",
      setLanguage: () => {},
      toggleLanguage: () => {},
      isEn: false,
      isRtl: true,
      dir: "rtl",
      t: (key: string, fallback?: string) => fallback || key,
      tx: (ar: string, en: string) => ar,
      formatComponent: (c: string) => c,
      formatStatus: (s: string) => s,
      formatBloodGroup: (bg: string) => bg,
      formatDate: (d: any) => (d ? new Date(d).toLocaleDateString("ar-EG") : "—"),
      formatDateTime: (d: any) => (d ? new Date(d).toLocaleString("ar-EG") : "—"),
      translateText: (t: string) => t,
    };
  }
  return context;
}
