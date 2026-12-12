export const DEFAULT_TIMEZONE = "Africa/Cairo";

/**
 * Format a Date or timestamp to local Egypt time string (e.g. 08:58 م)
 */
export function formatCairoTime(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  try {
    const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: DEFAULT_TIMEZONE,
      hour12: true
    });
  } catch {
    return "-";
  }
}

/**
 * Format a Date to local Egypt date string (e.g. ٢٠٢٦/١٠/٠١)
 */
export function formatCairoDate(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  try {
    const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("ar-EG", {
      timeZone: DEFAULT_TIMEZONE
    });
  } catch {
    return "-";
  }
}

/**
 * Decompose current date into Cairo year, month, day, hour (0-23), minute, second
 */
export function getCairoTimeParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") {
      map[p.type] = parseInt(p.value, 10);
    }
  }
  return {
    year: map.year || date.getFullYear(),
    month: map.month || (date.getMonth() + 1),
    day: map.day || date.getDate(),
    hour: map.hour === 24 ? 0 : (map.hour || 0),
    minute: map.minute || 0,
    second: map.second || 0
  };
}

/**
 * Get start of day and end of day in Cairo timezone as Date objects
 */
export function getCairoDayRange(date: Date = new Date()): {
  startOfDay: Date;
  endOfDay: Date;
  dateString: string;
} {
  const parts = getCairoTimeParts(date);
  const pad = (n: number) => n.toString().padStart(2, "0");
  const dateString = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;

  const offsetFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: DEFAULT_TIMEZONE,
    timeZoneName: "shortOffset"
  });
  const offsetPart = offsetFormatter.formatToParts(date).find(p => p.type === "timeZoneName")?.value || "GMT+3";
  const offsetClean = offsetPart.replace("GMT", "").trim() || "+03:00";

  let formattedOffset = "+03:00";
  const match = offsetClean.match(/^([+-])?(\d+)(?::(\d+))?$/);
  if (match) {
    const sign = match[1] || "+";
    const h = match[2].padStart(2, "0");
    const m = (match[3] || "00").padStart(2, "0");
    formattedOffset = `${sign}${h}:${m}`;
  }

  const startOfDay = new Date(`${dateString}T00:00:00.000${formattedOffset}`);
  const endOfDay = new Date(`${dateString}T23:59:59.999${formattedOffset}`);

  return {
    startOfDay,
    endOfDay,
    dateString
  };
}

/**
 * Format a Date or timestamp to local Egypt time string with seconds (e.g. 05:24:44 م)
 */
export function formatCairoTimeWithSeconds(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  try {
    const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
    if (isNaN(d.getTime())) return "-";
    const parts = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZone: DEFAULT_TIMEZONE
    }).formatToParts(d);

    let hour = "";
    let minute = "";
    let second = "";
    let dayPeriod = "";

    for (const p of parts) {
      if (p.type === "hour") hour = p.value;
      else if (p.type === "minute") minute = p.value;
      else if (p.type === "second") second = p.value;
      else if (p.type === "dayPeriod") dayPeriod = p.value.toUpperCase() === "PM" ? "م" : "ص";
    }

    return `${hour}:${minute}:${second} ${dayPeriod}`;
  } catch {
    return "-";
  }
}

/**
 * Format date to standard Gregorian string in Cairo timezone (e.g. 2026/11/07)
 */
export function formatCairoDateStandard(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  try {
    const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
    if (isNaN(d.getTime())) return "-";
    const parts = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: DEFAULT_TIMEZONE
    }).formatToParts(d);

    let year = "";
    let month = "";
    let day = "";
    for (const p of parts) {
      if (p.type === "year") year = p.value;
      else if (p.type === "month") month = p.value;
      else if (p.type === "day") day = p.value;
    }
    return `${year}/${month}/${day}`;
  } catch {
    return "-";
  }
}

/**
 * Get human-readable relative time in Arabic (e.g. الآن, منذ 5 دقائق, منذ ساعتين, أمس, منذ 3 أيام)
 */
export function getRelativeTimeArabic(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  try {
    const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
    if (isNaN(d.getTime())) return "-";
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

    if (diffSec < 60) return "الآن";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin === 1) return "منذ دقيقة";
    if (diffMin === 2) return "منذ دقيقتين";
    if (diffMin >= 3 && diffMin <= 10) return `منذ ${diffMin} دقائق`;
    if (diffMin < 60) return `منذ ${diffMin} دقيقة`;

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours === 1) return "منذ ساعة";
    if (diffHours === 2) return "منذ ساعتين";
    if (diffHours >= 3 && diffHours <= 10) return `منذ ${diffHours} ساعات`;
    if (diffHours < 24) return `منذ ${diffHours} ساعة`;

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "أمس";
    if (diffDays === 2) return "منذ يومين";
    if (diffDays >= 3 && diffDays <= 10) return `منذ ${diffDays} أيام`;
    return `منذ ${diffDays} يوم`;
  } catch {
    return "-";
  }
}
