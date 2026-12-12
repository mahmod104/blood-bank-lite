// تعريف شامل ودقيق لصلاحيات موظفي وأخصائيي بنك الدم المركزي

export interface BloodBankPermissionItem {
  id: string;
  label: string;
  desc: string;
}

export interface BloodBankPermissionGroup {
  id: string;
  name: string;
  icon: string;
  description: string;
  permissions: BloodBankPermissionItem[];
}

export const BLOOD_BANK_PERMISSION_GROUPS: BloodBankPermissionGroup[] = [
  {
    id: "registration",
    name: "استقبال وتسجيل الحالات والمتبرعين",
    icon: "📋",
    description: "إدارة سجل المرضى والحالات، تسجيل المتبرعين، وتحديث البيانات",
    permissions: [
      { id: "bb.reg.view", label: "عرض سجل الحالات والمتبرعين", desc: "استعراض بيانات المرضى والمتبرعين" },
      { id: "bb.reg.add_case", label: "تسجيل واستقبال حالة مريض", desc: "فتح ملف طلب دم لمريض جديد وتحديد الفصائل المطلوبة" },
      { id: "bb.reg.add_donor", label: "تسجيل متبرع جديد", desc: "إدخال بيانات متبرع جديد واستبيان فحص الأهلية" },
      { id: "bb.reg.edit", label: "تعديل بيانات الحالات والمتبرعين", desc: "تعديل أرقام الهواتف والبيانات الشخصية وتحديث السجل" },
    ]
  },
  {
    id: "phlebotomy_inflow",
    name: "سحب الدم والتوريد الخارجي",
    icon: "💉",
    description: "سحب العينات وتوليد أرقام اللين والباركود وتوريد الشحنات الخارجية",
    permissions: [
      { id: "bb.phlebotomy.execute", label: "تسجيل عملية سحب دم (Phlebotomy)", desc: "سحب العينة، ربط الكيس بالمتبرع، وتوليد رقم اللين (Line No)" },
      { id: "bb.inflow.create", label: "توريد واستلام أكياس خارجية", desc: "إدخال أكياس الدم الموردة من بنوك ومستشفيات أخرى" },
      { id: "bb.inflow.edit", label: "تعديل بيانات كيس / إذن توريد", desc: "تعديل اسم المورد، أرقام الفواتير، وموقع التخزين" },
    ]
  },
  {
    id: "stock_processing",
    name: "رصيد الثلاجات وفصل المشتقات",
    icon: "🩸",
    description: "متابعة المخزون الحي، فصل المشتقات، وطباعة ملصقات الباركود",
    permissions: [
      { id: "bb.stock.view", label: "الاطلاع على رصيد الثلاجات والمخزون", desc: "متابعة الأكياس المتاحة، الفصائل، وأماكن الحفظ" },
      { id: "bb.processing.execute", label: "فصل مشتقات الدم (Component Processing)", desc: "فصل كرات الدم الحمراء، البلازما الطازجة، الصفائح، والكرايو" },
      { id: "bb.barcode.print", label: "طباعة باركود الكيس والبيانات", desc: "طباعة ملصق الباركود الطبي الشامل (ISBT/Code128)" },
    ]
  },
  {
    id: "serology",
    name: "الفحوصات الطبية والسيرولوجي",
    icon: "🧪",
    description: "فحص الفيروسات (HIV, HCV, HBV, Syphilis) واعتماد الأمان",
    permissions: [
      { id: "bb.serology.view", label: "عرض نتائج الفحوصات الفيروسية", desc: "الاطلاع على نتائج الفحص المعملي والسيرولوجي" },
      { id: "bb.serology.update", label: "توثيق واعتماد نتائج الفيروسات", desc: "إدخال وتأكيد نتائج الفحص المعملي للأكياس واعتماد سلامتها" },
      { id: "bb.cert.issue", label: "إصدار وطباعة شهادة الأمان", desc: "طباعة شهادة السلامة الطبية الرسمية للكيس" },
    ]
  },
  {
    id: "compatibility",
    name: "التوافق ونقل الدم (Cross-Match)",
    icon: "🔬",
    description: "مطابقة فصائل الدم واختبارات التوافق وحجز الأكياس",
    permissions: [
      { id: "bb.compat.view", label: "عرض سجلات التوافق والمطابقة", desc: "الاطلاع على نتائج اختبارات التوافق السابقة والحالية" },
      { id: "bb.compat.execute", label: "إجراء اختبار التوافق وحجز الكيس", desc: "توثيق التوافق المخبري وحجز كيس دم محدد لمريض معين" },
    ]
  },
  {
    id: "issuing",
    name: "صرف ومبيعات الدم والفواتير",
    icon: "📤",
    description: "صرف الدم للمستشفيات والمرضى وإصدار الفواتير المالية",
    permissions: [
      { id: "bb.issue.execute", label: "صرف أكياس الدم", desc: "تنفيذ إذن صرف كيس دم (حكومي / خاص / طوارئ / نقدي)" },
      { id: "bb.invoice.create", label: "إصدار وطباعة فواتير الصرف والمبيعات", desc: "توليد فواتير المبيعات وسندات الصرف المعتمدة" },
      { id: "bb.issue.cancel", label: "إلغاء الصرف واسترجاع الكيس", desc: "إلغاء إذن الصرف وإعادة كيس الدم إلى الثلاجة" },
    ]
  },
  {
    id: "disposal",
    name: "الإتلاف والإسقاط الطبي",
    icon: "🗑️",
    description: "إعدام الأكياس المنتهية أو الإيجابية للفيروسات وتوثيق المحاضر",
    permissions: [
      { id: "bb.disposal.execute", label: "تسجيل إتلاف كيس دم", desc: "إسقاط الكيس من المخزون وتحديد سبب الإعدام الطبي" },
      { id: "bb.disposal.print", label: "طباعة محضر الإتلاف الطبي", desc: "إصدار وطباعة محضر الإعدام المعتمد للجهات الرقابية" },
    ]
  },
  {
    id: "reports",
    name: "التقارير والإحصائيات الشاملة",
    icon: "📑",
    description: "تقارير الوارد والمنصرف والمخزون وحركات المتبرعين",
    permissions: [
      { id: "bb.reports.view", label: "عرض التقارير والإحصائيات", desc: "الاطلاع على لوحات البيانات ومؤشرات الأداء" },
      { id: "bb.reports.export", label: "تصدير التقارير إلى Excel وطباعتها", desc: "استخراج كشوفات البيانات وملفات الإكسيل المطبوعة" },
    ]
  },
  {
    id: "staff_mgmt",
    name: "إدارة موظفي وصلاحيات بنك الدم",
    icon: "👤",
    description: "إضافة وتعديل حسابات أخصائيي وموظفي بنك الدم",
    permissions: [
      { id: "bb.users.manage", label: "إدارة موظفي بنك الدم وصلاحياتهم", desc: "إضافة موظف، تعيين الأدوار، وتعديل كلمات المرور" },
    ]
  },
  {
    id: "store",
    name: "مخزن مستلزمات وأدوات التشغيل",
    icon: "📦",
    description: "إدارة رصيد المستلزمات، الوارد والصادر، والجرد الشهري",
    permissions: [
      { id: "bb.store.view", label: "عرض رصيد مخزن المستلزمات", desc: "الاطلاع على أصناف وأرصدة مستلزمات التشغيل" },
      { id: "bb.store.manage", label: "إدارة الصرف والوارد والجرد للمخزن", desc: "تسجيل الإضافات، الصرف، تعديل الأصناف، واعتماد الجرد الشهري" },
    ]
  }
];

// قوالب الأدوار الجاهزة لبنك الدم (بضغطة زر واحدة)
export const BLOOD_BANK_ROLE_PRESETS = [
  {
    roleId: "DIRECTOR",
    title: "مدير بنك الدم المركزي",
    icon: "👑",
    desc: "صلاحيات إدارية وفنية كاملة على جميع أقسام وعمليات بنك الدم",
    badge: "مدير كامل",
    badgeColor: "#be123c",
    permissions: ["*"]
  },
  {
    roleId: "SEROLOGY_DOC",
    title: "أخصائي سيرولوجي وفحوصات معملية",
    icon: "🧪",
    desc: "الفحوصات الطبية، نتائج الفيروسات، التوافق، شهادات الأمان، ورصيد الثلاجات",
    badge: "طبيب معمل",
    badgeColor: "#0284c7",
    permissions: [
      "bb.serology.view", "bb.serology.update", "bb.cert.issue",
      "bb.compat.view", "bb.compat.execute",
      "bb.stock.view", "bb.barcode.print", "bb.reports.view"
    ]
  },
  {
    roleId: "PHLEBOTOMY_TECH",
    title: "فني سحب وتجميع مشتقات",
    icon: "💉",
    desc: "سحب الدم، تسجيل رقم اللين، فصل المشتقات، رصيد الثلاجات، والتوريد",
    badge: "فني سحب وفصل",
    badgeColor: "#059669",
    permissions: [
      "bb.reg.view", "bb.reg.add_donor",
      "bb.phlebotomy.execute", "bb.inflow.create", "bb.inflow.edit",
      "bb.stock.view", "bb.processing.execute", "bb.barcode.print"
    ]
  },
  {
    roleId: "RECEPTIONIST",
    title: "مسؤول استقبال وتسجيل الحالات",
    icon: "📋",
    desc: "استقبال المرضى وتسجيل الحالات واستبيان المتبرعين والتوافق",
    badge: "استقبال وتسجيل",
    badgeColor: "#d97706",
    permissions: [
      "bb.reg.view", "bb.reg.add_case", "bb.reg.add_donor", "bb.reg.edit",
      "bb.compat.view", "bb.stock.view"
    ]
  },
  {
    roleId: "ISSUING_OFFICER",
    title: "مسؤول صرف وتوزيع الأكياس والفواتير",
    icon: "📤",
    desc: "صرف الأكياس، إصدار الفواتير وسندات الصرف، التوافق، ورصيد الثلاجات",
    badge: "صرف وفواتير",
    badgeColor: "#7c3aed",
    permissions: [
      "bb.stock.view", "bb.compat.view",
      "bb.issue.execute", "bb.invoice.create", "bb.issue.cancel",
      "bb.reports.view"
    ]
  },
  {
    roleId: "QUALITY_OFFICER",
    title: "مسؤول جودة وإتلاف طبي",
    icon: "🛡️",
    desc: "إتلاف الأكياس المنتهية وغير المطابقة، محاضر الإعدام، شهادات الأمان والتقارير",
    badge: "جودة وإعدام",
    badgeColor: "#dc2626",
    permissions: [
      "bb.stock.view", "bb.serology.view", "bb.cert.issue",
      "bb.disposal.execute", "bb.disposal.print",
      "bb.reports.view", "bb.reports.export"
    ]
  },
  {
    roleId: "CUSTOM",
    title: "صلاحيات مخصصة",
    icon: "⚙️",
    desc: "تحديد الصلاحيات يدوياً بحرية كاملة لكل موظف",
    badge: "مخصص",
    badgeColor: "#64748b",
    permissions: []
  }
];

// دالة فحص امتلاك موظف بنك الدم لصلاحية معينة
export function hasBloodBankPermission(userPermissions: string[] | undefined, requiredPerm: string): boolean {
  if (!userPermissions || !Array.isArray(userPermissions)) return false;
  if (userPermissions.includes("*") || userPermissions.includes("blood_bank.*")) return true;
  return userPermissions.includes(requiredPerm);
}

