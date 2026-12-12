/**
 * bloodCompatibility.ts
 * دوال مساعدة لفحص توافق الدم — قابلة للاستخدام في Client و Server
 * Blood Compatibility Helper — usable on both Client & Server
 */

/**
 * تحديد نوع المكوّن: هل هو بلازما / FFP أم كريات حمراء / صفائح؟
 * Plasma components: FFP, FP, CSP, Cryo, Cryoprecipitate, Plasma
 */
export function isPlasmaComponent(component: string): boolean {
  if (!component) return false;
  const c = component.toLowerCase().replace(/\s/g, "");
  return (
    c.includes("ffp") ||
    c.includes("fp") ||
    c.includes("plasma") ||
    c.includes("cryo") ||
    c.includes("csp") ||
    c.includes("sdp") ||
    c.includes("بلازما") ||
    c.includes("كرايو") ||
    c.includes("مروقة")
  );
}

/**
 * فحص توافق نقل الدم (كرات الدم الحمراء / RBC)
 *
 * يُرجع:
 *  "COMPATIBLE"  → نفس الفصيلة، صرف آمن بدون تحذير
 *  "WARN"        → متوافق طبياً لكن ليس نفس الفصيلة → تحذير وانتظار موافقة
 *  "BLOCKED"     → غير متوافق طبياً → يُمنع الصرف نهائياً
 *
 * جدول توافق RBC (الكيس → المريض):
 *   O-  → معطي عام: يصلح لأي فصيلة
 *   O+  → O+, A+, B+, AB+
 *   A-  → A-, A+, AB-, AB+
 *   A+  → A+, AB+
 *   B-  → B-, B+, AB-, AB+
 *   B+  → B+, AB+
 *   AB- → AB-, AB+
 *   AB+ → AB+ فقط (مستقبل عام)
 */
export function checkRBCBloodCompatibility(
  donorGroup: string,
  patientGroup: string
): "COMPATIBLE" | "WARN" | "BLOCKED" {
  if (!donorGroup || !patientGroup) return "WARN";

  const normalize = (g: string) =>
    g.trim().toUpperCase().replace(/\s/g, "").replace("POS", "+").replace("NEG", "-");

  const donor = normalize(donorGroup);
  const patient = normalize(patientGroup);

  // نفس الفصيلة تماماً → متوافق 100%
  if (donor === patient) return "COMPATIBLE";

  // جدول التوافق: المفتاح = فصيلة المتبرع (الكيس)، القيمة = فصائل المرضى الذين يمكن إعطاؤهم
  const rbcCompatibility: Record<string, string[]> = {
    "O-":  ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+":  ["O+", "A+", "B+", "AB+"],
    "A-":  ["A-", "A+", "AB-", "AB+"],
    "A+":  ["A+", "AB+"],
    "B-":  ["B-", "B+", "AB-", "AB+"],
    "B+":  ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
  };

  const allowedRecipients = rbcCompatibility[donor] || [];

  if (allowedRecipients.includes(patient)) {
    // متوافق طبياً لكن ليس نفس الفصيلة → تحذير
    return "WARN";
  }

  // غير متوافق نهائياً → يُمنع الصرف
  return "BLOCKED";
}

// خريطة التوافق للبلازما ومشتقاتها (FFP, Cryo, Plasma)
// فصيلة AB هي المعطي العام للبلازما لأنها خالية تماماً من الأجسام المضادة (Anti-A و Anti-B)
// بينما الفصائل A و B و O تحتوي أجساماً مضادة تهاجم كرات دم المريض غير المتطابقة
export const plasmaDonorsMap: Record<string, string[]> = {
  "O-": ["O-", "O+", "AB-", "AB+"],
  "O+": ["O+", "O-", "AB+", "AB-"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "A-", "AB+", "AB-"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "B-", "AB+", "AB-"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+", "AB-"],
};

/**
 * فحص توافق البلازما (FFP, Plasma, Cryo) — بروتوكول التوافق المناعي للبلازما
 *
 * يُرجع:
 *  "COMPATIBLE"  → نفس الفصيلة أو كيس AB معتمد كمعطي عام
 *  "WARN"        → متوافق طبياً كبديل آمن
 *  "BLOCKED"     → غير متوافق مناعياً (يحتوي أجساماً مضادة تدمر كرات دم المريض)
 */
export function checkPlasmaCompatibility(
  bagGroup: string,
  patientGroup: string
): "COMPATIBLE" | "WARN" | "BLOCKED" {
  if (!bagGroup || !patientGroup) return "WARN";

  const normalize = (g: string) =>
    g.trim().toUpperCase().replace(/\s/g, "").replace("POS", "+").replace("NEG", "-");

  const donor = normalize(bagGroup);
  const patient = normalize(patientGroup);

  // نفس الفصيلة تماماً → متوافق 100%
  if (donor === patient) return "COMPATIBLE";

  const allowedDonors = plasmaDonorsMap[patient] || [];

  if (allowedDonors.includes(donor)) {
    // إذا كان كيس البلازما من فصيلة AB (سواء موجب أو سالب) فهو معطٍ عام آمن تماماً
    if (donor.startsWith("AB")) {
      return "COMPATIBLE";
    }
    return "WARN";
  }

  // إذا لم يكن ضمن المتبرعين المصرح بهم للبلازما → يُمنع الصرف
  return "BLOCKED";
}

export function isPlateletComponent(component: string): boolean {
  if (!component) return false;
  const c = component.toLowerCase().replace(/\s/g, "");
  return (
    c.includes("platelet") ||
    c.includes("plt") ||
    c.includes("صفائح") ||
    c.includes("صفايح")
  );
}

/**
 * فحص توافق الصفائح الدموية (Platelets / PLT)
 * في معظم المستشفيات وبنوك الدم (أكثر من 90%):
 * الصفائح تنقل عامة دون اشتراط تطابق فصيلي دقيق، ويسمح بنقلها لأي مريض.
 * إذا كانت نفس الفصيلة -> COMPATIBLE
 * إذا كانت فصيلة مختلفة -> WARN (تنبيه توضيحي فقط مع السماح بالصرف الفوري دون حظر نهائياً)
 */
export function checkPlateletCompatibility(
  bagGroup: string,
  patientGroup: string
): "COMPATIBLE" | "WARN" | "BLOCKED" {
  if (!bagGroup || !patientGroup) return "WARN";

  const normalize = (g: string) =>
    g.trim().toUpperCase().replace(/\s/g, "").replace("POS", "+").replace("NEG", "-");

  const donor = normalize(bagGroup);
  const patient = normalize(patientGroup);

  // إذا كانت متطابقة في الفصيلة -> متطابقة تماماً 100%
  if (donor === patient) return "COMPATIBLE";

  // فصيلة مختلفة في الصفائح: مسموح بها طبياً ونظامياً (لا يتم حظرها BLOCKED إطلاقاً)
  return "WARN";
}

/**
 * دالة موحّدة: تفحص التوافق حسب نوع المكوّن تلقائياً
 * الأساسية للاستخدام في كل الصفحات بدلاً من checkRBCBloodCompatibility مباشرة
 */
export function checkBloodCompatibility(
  bagGroup: string,
  patientGroup: string,
  component: string
): "COMPATIBLE" | "WARN" | "BLOCKED" {
  if (isPlasmaComponent(component)) {
    return checkPlasmaCompatibility(bagGroup, patientGroup);
  }
  if (isPlateletComponent(component)) {
    return checkPlateletCompatibility(bagGroup, patientGroup);
  }
  return checkRBCBloodCompatibility(bagGroup, patientGroup);
}
