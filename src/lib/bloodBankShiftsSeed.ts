export const DEFAULT_DEPARTMENT_OPTIONS: string[] = [
  "شفت اللونج",
  "قسم التبرع",
  "قسم الصرف",
  "قسم المشتقات / الفصل",
  "قسم السيرولوجي",
  "السيستم",
  "الصباحي",
  "الأفتر",
  "النايت",
  "التوافق والمناعة",
  "إداري",
];

export const DEFAULT_CYCLE_HEADERS: string[] = [
  "شفت اللونج",
  "قسم التبرع",
  "قسم الصرف",
  "قسم المشتقات / الفصل",
  "قسم السيرولوجي",
  "النايت",
  "",
  "",
  "",
  "",
];

export const MAX_SHIFT_COLUMNS = 10;

export function normalizeShiftPersonName(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function isSameShiftPerson(cellValue: string | null | undefined, staffName: string): boolean {
  const a = normalizeShiftPersonName(cellValue);
  const b = normalizeShiftPersonName(staffName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  return false;
}

export function buildDateRangeDays(
  startDateStr: string,
  endDateStr: string
): { dateStr: string; dayName: string }[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateStr) || !/^\d{4}-\d{2}-\d{2}$/.test(endDateStr)) {
    return [];
  }
  const start = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const result: { dateStr: string; dayName: string }[] = [];
  let count = 0;
  for (let d = new Date(start); d <= end && count < 62; d.setUTCDate(d.getUTCDate() + 1)) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    result.push({
      dateStr: `${y}-${m}-${day}`,
      dayName: dayNames[d.getUTCDay()],
    });
    count++;
  }
  return result;
}

export function getDefaultMonthRange(isoDateStr: string): {
  startDate: string;
  endDate: string;
  cycleKey: string;
  title: string;
} {
  const [yStr, mStr] = isoDateStr.split("-");
  const year = Number(yStr) || new Date().getUTCFullYear();
  const month = Number(mStr) || new Date().getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  const startDate = `${year}-${mm}-01`;
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;
  return {
    startDate,
    endDate,
    cycleKey: `${startDate}_to_${endDate}`,
    title: `جدول ${startDate} إلى ${endDate}`,
  };
}

export function normalizeHeadersArray(headers: string[] | undefined | null): string[] {
  const out: string[] = [];
  for (let i = 0; i < MAX_SHIFT_COLUMNS; i++) {
    out.push((headers?.[i] || "").trim());
  }
  return out;
}
