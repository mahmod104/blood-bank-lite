// =========================================================================
// دليل وهيكل صلاحيات منظومة ERB Central System الشاملة
// =========================================================================

export interface PermissionDefinition {
  id: string;
  label: string;
  description: string;
}

export interface PermissionModule {
  id: string;
  name: string;
  englishName: string;
  icon: string;
  color: string;
  bgColor: string;
  borderColor: string;
  description: string;
  permissions: PermissionDefinition[];
}

export const SYSTEM_MODULES: PermissionModule[] = [
  {
    id: "HR",
    name: "الموارد البشرية وشؤون الموظفين",
    englishName: "Human Resources",
    icon: "👥",
    color: "#2563eb",
    bgColor: "#eff6ff",
    borderColor: "#bfdbfe",
    description: "إدارة بيانات الموظفين، الرواتب، الحضور والانصراف، الإجازات، والوثائق",
    permissions: [
      { id: "hr.view", label: "استعراض بيانات الموظفين", description: "إمكانية البحث والاطلاع على ملفات وسجلات الموظفين" },
      { id: "hr.manage_employees", label: "إضافة وتعديل الموظفين", description: "صلاحية إنشاء ملف موظف جديد أو تعديل بياناته الوظيفية" },
      { id: "hr.payroll", label: "إدارة الرواتب والمسيرات", description: "احتساب الرواتب، البدلات، الخصومات، وصرف مسيرات الأجور" },
      { id: "hr.attendance", label: "الحضور والانصراف وأجهزة البصمة", description: "متابعة سجلات البصمة، تسجيل الحضور اليدوي وتحديث الشيفتات" },
      { id: "hr.leaves", label: "إدارة الإجازات والأذونات", description: "الموافقة على طلبات الإجازات والأذونات الرسمية والاعتيادية" },
      { id: "hr.loans", label: "إدارة السلف والعهد المالية", description: "صرف السلف للموظفين وجدولة الأقساط وتسوية العهد" },
      { id: "hr.penalties", label: "الجزاءات والمكافآت", description: "تطبيق لوائح الجزاءات الإدارية والمكافآت التشجيعية" },
      { id: "hr.reports", label: "التقارير والإحصائيات الإدارية", description: "تصدير وطباعة تقارير الحضور، الرواتب، وحركة العاملين" },
    ],
  },
  {
    id: "INVENTORY",
    name: "إدارة المخازن والمستودعات",
    englishName: "Inventory Management",
    icon: "📦",
    color: "#d97706",
    bgColor: "#fffbeb",
    borderColor: "#fde68a",
    description: "الأصناف، أذونات الإضافة والصرف، الجرد المخزني، والباركود",
    permissions: [
      { id: "inventory.view", label: "استعراض المخزون والأصناف", description: "الاطلاع على كميات وأسعار الأصناف في مختلف المستودعات" },
      { id: "inventory.manage_items", label: "إضافة وتعديل الأصناف", description: "تسجيل أصناف جديدة، تعديل كروت الصنف، وتعيين أسعار البيع والشراء" },
      { id: "inventory.inflow", label: "أذونات الإضافة والاستلام", description: "تسجيل فواتير وأذون استلام البضائع من الموردين" },
      { id: "inventory.outflow", label: "أذونات الصرف والتحويل", description: "إصدار أذون صرف المواد أو تحويل الأصناف بين المستودعات" },
      { id: "inventory.stocktaking", label: "الجرد المخزني والتسويات", description: "إجراء دورات الجرد السنوي والدوري ومعالجة العجز والزيادة" },
      { id: "inventory.barcode", label: "طباعة وإدارة الباركود", description: "توليد ملصقات الباركود والباركود الحراري للأصناف" },
      { id: "inventory.reports", label: "تقارير المخزون وحركة الأصناف", description: "تقارير كارت الصنف، حد الأمان، والراكد وبطيء الحركة" },
    ],
  },
  {
    id: "ACCOUNTING",
    name: "الحسابات والمالية العامة",
    englishName: "Financial & Accounting",
    icon: "💰",
    color: "#059669",
    bgColor: "#ecfdf5",
    borderColor: "#a7f3d0",
    description: "شجرة الحسابات، قيود اليومية، سندات القبض والصرف، والقوائم المالية",
    permissions: [
      { id: "accounting.view", label: "استعراض شجرة الحسابات والقيود", description: "الاطلاع على الدليل المحاسبي وحركات قيود اليومية العامة" },
      { id: "accounting.journal", label: "إنشاء وترحيل قيود اليومية", description: "تسجيل القيود المحاسبية اليدوية وترحيل القيود المعلقة" },
      { id: "accounting.vouchers", label: "سندات القبض وسندات الصرف", description: "إصدار وتوثيق سندات الاستلام النقدي وصرف الشيكات" },
      { id: "accounting.treasury", label: "إدارة الخزائن والحسابات البنكية", description: "متابعة رصيد الخزينة الحية، التحويلات البنكية، والمطابقات" },
      { id: "accounting.cost_centers", label: "مراكز التكلفة والمشاريع", description: "توزيع المصروفات والإيرادات على مراكز التكلفة والمشاريع" },
      { id: "accounting.statements", label: "ميزان المراجعة والقوائم المالية", description: "استخراج ميزان المراجعة، قائمة الدخل، والميزانية العمومية" },
      { id: "accounting.reports", label: "التقارير المالية والختامية", description: "كشوف الحساب، دفاتر الأستاذ العام، وتقارير الضرائب" },
    ],
  },
  {
    id: "SALES",
    name: "المبيعات ونقاط البيع (POS)",
    englishName: "Sales & POS",
    icon: "🛒",
    color: "#7c3aed",
    bgColor: "#f5f3ff",
    borderColor: "#ddd6fe",
    description: "فواتير المبيعات، الكاشير ونقاط البيع، العملاء، والتحصيلات",
    permissions: [
      { id: "sales.view", label: "استعراض المبيعات والفواتير", description: "الاطلاع على سجل فواتير البيع وأرصدة العملاء" },
      { id: "sales.pos", label: "استخدام نقطة البيع (POS Cashier)", description: "صلاحية فتح الكاشير السريع وإجراء عمليات البيع المباشر" },
      { id: "sales.invoices", label: "إنشاء وإدارة فواتير المبيعات", description: "إصدار فواتير بيع آجلة ونقدية وتعديل الخصومات والأسعار" },
      { id: "sales.customers", label: "إدارة بيانات وأرصدة العملاء", description: "تسجيل عملاء جدد، تعيين الحدود الائتمانية، وفترات السداد" },
      { id: "sales.payments", label: "تسجيل التحصيلات والمدفوعات", description: "استلام دفعات العملاء وتسوية الفواتير المستحقة" },
      { id: "sales.shifts", label: "فتح وإغلاق شيفتات الكاشير", description: "إدارة ورديات البيع وجرد النقدية وإغلاق الصندوق اليومي" },
      { id: "sales.reports", label: "تقارير المبيعات والأرباح", description: "تحليلات المبيعات اليومية، ربحية الأصناف، ومبيعات المناديب" },
    ],
  },
  {
    id: "BLOOD_BANK",
    name: "بنك الدم المركزي والمعامل",
    englishName: "Blood Bank & Laboratory",
    icon: "🩸",
    color: "#e11d48",
    bgColor: "#fff1f2",
    borderColor: "#fecdd3",
    description: "تسجيل الحالات، التوريد، التبرع، التوافق المجهري، الصرف، والإتلاف",
    permissions: [
      { id: "blood_bank.view", label: "استعراض المخزون والرصيد الحي", description: "الاطلاع على أكياس الدم في الثلاجات وحاسبة الفصائل وتنبيهات الصلاحية" },
      { id: "blood_bank.registration", label: "تسجيل واستقبال الحالات (Section 1)", description: "إدخال طلبات الحالات بالرقم الطبي/القومي واختيار الفئة المالية" },
      { id: "blood_bank.inflow", label: "التوريد والاستلام الخارجي", description: "استلام شحنات أكياس الدم الواردة وتوثيق رقم التيوب والـ Lot" },
      { id: "blood_bank.donors", label: "سجل المتبرعين وسحب التبرعات", description: "تسجيل المتبرعين الداخليين، سحب الأكياس، وفصل مشتقات الصفائح" },
      { id: "blood_bank.serology", label: "الفحوصات الفيروسية والسيرولوجي", description: "توثيق نتائج فحص الفيروسات الإلزامية واعتماد شهادات السلامة" },
      { id: "blood_bank.compatibility", label: "التوافق والمطابقة المجهرية (Stage 1)", description: "إجراء التوافق السريري وطباعة باركود مرحلة التوافق المؤقت" },
      { id: "blood_bank.issue", label: "صرف ونقل الدم ومبيعاته (Stage 2)", description: "الصرف الفعلي للأكياس، الصرف المباشر، وطباعة الباركود المعتمد" },
      { id: "blood_bank.disposal", label: "الإتلاف والإسقاط الطبي (Section 7)", description: "توثيق محاضر إعدام الأكياس بأقسام التبرع والمشتقات والصرف" },
      { id: "blood_bank.reports", label: "تقارير بنك الدم والإحصائيات", description: "استخراج تقارير الصرف، الاستهلاك، والهدر الطبي الشامل" },
    ],
  },
  {
    id: "COSMETICS",
    name: "روز لافندر للتجميل والتصنيع",
    englishName: "Rose Cosmetics & Manufacturing",
    icon: "🌸",
    color: "#c98860",
    bgColor: "#fdf8f4",
    borderColor: "#f5c99a",
    description: "إدارة الخامات، تركيبات المنتجات، تشغيل الإنتاج، الكاشير، وفواتير المبيعات",
    permissions: [
      { id: "cosmetics.view", label: "استعراض نظام روز لافندر للتجميل", description: "إمكانية فتح النظام والاطلاع على لوحة المؤشرات" },
      { id: "cosmetics.materials", label: "إدارة المواد الخام والأوزان", description: "إضافة وتعديل الخامات وتوريد وتعديل مخزون الجرامات" },
      { id: "cosmetics.products", label: "إدارة المنتجات والتراكيب والنسب", description: "تحديد نسب الخامات وتكاليف التعبئة والمصنعية وأسعار البيع" },
      { id: "cosmetics.production", label: "تشغيل دفعات الإنتاج والتصنيع", description: "تنفيذ أوامر التشغيل وخصم الخامات آلياً وزيادة رصيد العبوات" },
      { id: "cosmetics.pos", label: "نقطة البيع والكاشير المباشر", description: "صلاحية إصدار فواتير البيع السريعة والطباعة الحرارية" },
      { id: "cosmetics.invoices", label: "فواتير المبيعات والاسترجاع", description: "استعراض سجل الفواتير واسترجاع المبيعات وإلغاء العمليات" },
      { id: "cosmetics.reports", label: "التقارير والأرباح والإحصائيات", description: "تحليلات الأرباح الصافية، النواقص، وحركة المخزون" },
      { id: "cosmetics.settings", label: "الإعدادات العامة والنسخ الاحتياطي", description: "تعديل بيانات المتجر، الضرائب، واستيراد وتصدير البيانات" },
    ],
  },
  {
    id: "SYSTEM",
    name: "إدارة النظام والأمان العام",
    englishName: "System Administration",
    icon: "⚙️",
    color: "#475569",
    bgColor: "#f8fafc",
    borderColor: "#cbd5e1",
    description: "إدارة المستخدمين، منح وتحديد الصلاحيات، النسخ الاحتياطي، والترخيص",
    permissions: [
      { id: "system.users", label: "إدارة المستخدمين والصلاحيات", description: "إنشاء يوزرات للموظفين وتعيين وتعديل صلاحياتهم بدقة" },
      { id: "system.backup", label: "النسخ الاحتياطي واستعادة البيانات", description: "أخذ نسخ احتياطية لقاعدة البيانات واستعادتها وجدولتها" },
      { id: "system.license", label: "الترخيص وتفعيل البرامج", description: "تفعيل السيريال والاطلاع على الأجهزة المرخصة وتمديد الصلاحية" },
      { id: "system.audit", label: "سجل العمليات والرقابة (Audit Log)", description: "متابعة سجل حركات الدخول والتعديلات الحساسة للنظام" },
    ],
  },
];

// قوالب الأدوار الجاهزة (Role Templates)
export interface RoleTemplate {
  role: string;
  title: string;
  department: string;
  color: string;
  description: string;
  defaultPermissions: string[];
}

export const ROLE_TEMPLATES: Record<string, RoleTemplate> = {
  ADMIN: {
    role: "ADMIN",
    title: "المدير العام للنظام (Full Admin)",
    department: "ALL",
    color: "#0284c7",
    description: "صلاحيات إدارية شاملة لكافة البرامج والأقسام وإدارة المستخدمين",
    defaultPermissions: [
      "hr.*",
      "inventory.*",
      "accounting.*",
      "sales.*",
      "blood_bank.*",
      "cosmetics.*",
      "system.*",
    ],
  },
  HR_ADMIN: {
    role: "HR_ADMIN",
    title: "مدير الموارد البشرية",
    department: "HR",
    color: "#2563eb",
    description: "إدارة كاملة لملفات الموظفين، الرواتب، الحضور والانصراف، والتقارير",
    defaultPermissions: [
      "hr.view",
      "hr.manage_employees",
      "hr.payroll",
      "hr.attendance",
      "hr.leaves",
      "hr.loans",
      "hr.penalties",
      "hr.reports",
    ],
  },
  INVENTORY_ADMIN: {
    role: "INVENTORY_ADMIN",
    title: "مدير المخازن والمستودعات",
    department: "INVENTORY",
    color: "#d97706",
    description: "إدارة كاملة للمخازن، الأصناف، أذون الإضافة والصرف، والجرد المخزني",
    defaultPermissions: [
      "inventory.view",
      "inventory.manage_items",
      "inventory.inflow",
      "inventory.outflow",
      "inventory.stocktaking",
      "inventory.barcode",
      "inventory.reports",
    ],
  },
  ACCOUNTING_ADMIN: {
    role: "ACCOUNTING_ADMIN",
    title: "مدير الحسابات والمالية",
    department: "ACCOUNTING",
    color: "#059669",
    description: "إدارة كاملة لشجرة الحسابات، قيود اليومية، السندات، الخزائن، والقوائم المالية",
    defaultPermissions: [
      "accounting.view",
      "accounting.journal",
      "accounting.vouchers",
      "accounting.treasury",
      "accounting.cost_centers",
      "accounting.statements",
      "accounting.reports",
    ],
  },
  ACCOUNTING_SENIOR: {
    role: "ACCOUNTING_SENIOR",
    title: "محاسب عام / رئيس حسابات",
    department: "ACCOUNTING",
    color: "#0d9488",
    description: "تسجيل وترحيل قيود اليومية، السندات، دفاتر الأستاذ العام، ومراكز التكلفة",
    defaultPermissions: [
      "accounting.view",
      "accounting.journal",
      "accounting.vouchers",
      "accounting.cost_centers",
    ],
  },
  ACCOUNTING_TREASURY: {
    role: "ACCOUNTING_TREASURY",
    title: "أمين خزينة ومحاسب بنوك",
    department: "ACCOUNTING",
    color: "#0284c7",
    description: "إصدار سندات القبض والصرف، إدارة الخزائن والبنوك، ومتابعة الشيكات",
    defaultPermissions: [
      "accounting.view",
      "accounting.vouchers",
      "accounting.treasury",
    ],
  },
  ACCOUNTING_AUDITOR: {
    role: "ACCOUNTING_AUDITOR",
    title: "مراجع مالي ومدقق حسابات",
    department: "ACCOUNTING",
    color: "#6366f1",
    description: "استعراض القيود والدفاتر وميزان المراجعة والقوائم المالية (للاطلاع والتدقيق)",
    defaultPermissions: [
      "accounting.view",
      "accounting.statements",
      "accounting.reports",
    ],
  },
  SALES_ADMIN: {
    role: "SALES_ADMIN",
    title: "مدير المبيعات ونقاط البيع",
    department: "SALES",
    color: "#9333ea",
    description: "إصدار الفواتير، نقطة البيع POS، حسابات العملاء، والورديات اليومية",
    defaultPermissions: [
      "sales.view",
      "sales.pos",
      "sales.invoices",
      "sales.customers",
      "sales.payments",
      "sales.shifts",
      "sales.reports",
    ],
  },
  BLOOD_BANK_ADMIN: {
    role: "BLOOD_BANK_ADMIN",
    title: "مدير وأخصائي بنك الدم",
    department: "BLOOD_BANK",
    color: "#e11d48",
    description: "إدارة منظومة بنك الدم، استقبال الحالات، التوافق، الصرف، والإتلاف",
    defaultPermissions: [
      "blood_bank.view",
      "blood_bank.registration",
      "blood_bank.inflow",
      "blood_bank.donors",
      "blood_bank.serology",
      "blood_bank.compatibility",
      "blood_bank.issue",
      "blood_bank.disposal",
      "blood_bank.reports",
    ],
  },
  COSMETICS_ADMIN: {
    role: "COSMETICS_ADMIN",
    title: "مسؤول نظام روز لافندر للتجميل",
    department: "COSMETICS",
    color: "#c98860",
    description: "إدارة كاملة لتركيبات التجميل، خطوط الإنتاج، المخزون، ونقاط البيع",
    defaultPermissions: [
      "cosmetics.view",
      "cosmetics.materials",
      "cosmetics.products",
      "cosmetics.production",
      "cosmetics.pos",
      "cosmetics.invoices",
      "cosmetics.reports",
      "cosmetics.settings",
    ],
  },
  EMPLOYEE: {
    role: "EMPLOYEE",
    title: "موظف (بوابة ذاتية ومحدودة)",
    department: "تقنية المعلومات",
    color: "#475569",
    description: "تسجيل الحضور الذاتي ومتابعة الإجازات والراتب الشخصي فقط",
    defaultPermissions: [
      "hr.view",
      "hr.attendance",
      "hr.leaves",
    ],
  },
  CUSTOM: {
    role: "CUSTOM",
    title: "صلاحيات مخصصة (Custom Permissions)",
    department: "مخصص",
    color: "#0f172a",
    description: "تحديد تفصيلي للصلاحيات والأقسام المسموح للموظف بالوصول إليها",
    defaultPermissions: [],
  },
};

// Helper Functions
export function hasPermission(userPermissions: string[] | null | undefined, permId: string): boolean {
  if (!userPermissions || !Array.isArray(userPermissions)) return false;
  if (userPermissions.includes("*")) return true;
  if (userPermissions.includes(permId)) return true;

  // Wildcard check, e.g. "hr.*" covers "hr.view"
  const prefix = permId.split(".")[0];
  if (userPermissions.includes(`${prefix}.*`)) return true;

  return false;
}

export function canAccessModule(userPermissions: string[] | null | undefined, moduleId: string): boolean {
  if (!userPermissions || !Array.isArray(userPermissions)) return false;
  if (userPermissions.includes("*")) return true;
  const modLower = moduleId.toLowerCase();
  return userPermissions.some(
    (p) => p.toLowerCase().startsWith(`${modLower}.`) || p.toLowerCase() === `${modLower}.*`
  );
}

export function getAllAvailablePermissionIds(): string[] {
  const ids: string[] = [];
  SYSTEM_MODULES.forEach((m) => {
    m.permissions.forEach((p) => ids.push(p.id));
  });
  return ids;
}

