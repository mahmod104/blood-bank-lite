const GENERIC_ACTOR_TITLES = new Set([
  "فني سحب التبرع",
  "فني بنك الدم",
  "أخصائي بنك الدم",
  "د. أخصائي بنك الدم",
  "د. أخصائي المعمل وبنك الدم",
  "أخصائي معمل السيرولوجي",
  "أخصائي معمل بنك الدم",
  "فني قسم المشتقات والمعمل",
  "أخصائي معمل المشتقات",
  "أخصائي المشتقات",
  "مسؤول قسم الصرف",
  "أخصائي فصل الصفائح",
  "فني المعمل",
  "المختبر",
  "استقبال بنك الدم",
  "مدير بنك الدم",
  "مدير وأخصائي بنك الدم والمعامل",
  "المدير العام للنظام",
  "مستخدم النظام",
  "مستخدم بنك الدم",
  "أخصائي تحاليل بنك الدم",
  "قسم المشتقات",
  "قسم التبرع والاستقبال",
  "أخصائي سحب العينات بالمعمل",
  "Dr. Lab Specialist",
  "Phlebotomy Tech",
  "Serology Lab Specialist",
  "Blood Bank Specialist",
  "Component Lab Specialist",
  "Component Lab",
  "Lab Phlebotomist",
  "Lab Specialist",
  "Blood Bank Tech",
  "Dr. Blood Bank Specialist",
]);

export function isGenericActorTitle(val?: string | null): boolean {
  const s = (val || "").trim();
  return !s || GENERIC_ACTOR_TITLES.has(s);
}

/**
 * Returns the logged-in employee's real name when non-generic, otherwise the supplied fallback.
 */
export function getPreferredEmployeeName(
  sessionName?: string | null,
  fallback = ""
): string {
  const ses = (sessionName || "").trim();
  return ses && !isGenericActorTitle(ses) ? ses : fallback;
}

export function resolveRealEmployeeName(
  sessionName?: string | null,
  explicitName?: string | null,
  sessionEmail?: string | null
): string {
  const exp = (explicitName || "").trim();
  const ses = (sessionName || "").trim();
  if (exp && !isGenericActorTitle(exp)) return exp;
  if (ses && !isGenericActorTitle(ses)) return ses;
  return ses || exp || sessionEmail || "مستخدم بنك الدم";
}
