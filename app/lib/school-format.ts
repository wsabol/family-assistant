export function todayInTimeZone(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function formatSchoolDate(
  value: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" },
): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  // SQLite datetime('now') returns a UTC timestamp without an offset.
  const date = new Date(dateOnly ? `${value}T12:00:00Z` : value.includes("T") ? value : value.replace(" ", "T") + "Z");
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: dateOnly ? "UTC" : timeZone }).format(date);
}

export function datePart(value: string): string {
  return value.slice(0, 10);
}

export function addDays(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dayOfWeek(value: string): number {
  const day = new Date(`${value}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function monthBounds(month: string): { start: string; end: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = `${year}-${String(monthNumber).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { start, end: `${year}-${String(monthNumber).padStart(2, "0")}-${last}` };
}

export function moveMonth(month: string, amount: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}
