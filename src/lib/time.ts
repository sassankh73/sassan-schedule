import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || process.env.APP_TIMEZONE || "Europe/Stockholm";

/** "2026-12-03" + "09:30" in the business time zone -> UTC Date */
export function zonedToUtc(day: string, time: string): Date {
  return fromZonedTime(`${day}T${time}:00`, TZ);
}

export function dayKey(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, "yyyy-MM-dd");
}

export function hm(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, "HH:mm");
}

export function longDate(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, "EEEE d MMMM yyyy");
}

export function shortDate(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, "EEE d MMM");
}

export function todayKey(): string {
  return dayKey(new Date());
}

export function tzLabel(): string {
  return TZ.replace(/_/g, " ").split("/").pop() || TZ;
}

export function minutesBetween(a: Date | string, b: Date | string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

/** Enumerate yyyy-MM-dd days from start..end inclusive (calendar arithmetic, TZ-safe). */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const last = new Date(Date.UTC(ey, em - 1, ed));
  while (cur <= last && out.length < 800) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/** 0 = Sunday ... 6 = Saturday for a yyyy-MM-dd calendar day */
export function weekdayOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
