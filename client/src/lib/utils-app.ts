import type { Item, Trip } from "@shared/schema";

export const CATEGORIES = [
  { key: "clothing", label: "Clothing", icon: "Shirt" },
  { key: "toiletries", label: "Toiletries", icon: "Droplets" },
  { key: "tech", label: "Tech", icon: "Cable" },
  { key: "golf", label: "Golf", icon: "Flag" },
  { key: "beach", label: "Beach", icon: "Sun" },
  { key: "kids", label: "Kids", icon: "Baby" },
  { key: "docs", label: "Docs", icon: "FileText" },
  { key: "medical", label: "Medical", icon: "Plus" },
  { key: "snacks", label: "Snacks", icon: "Cookie" },
  { key: "misc", label: "Misc", icon: "Package" },
] as const;

export const OCCASIONS = [
  "travel", "breakfast", "active", "golf", "beach", "lunch", "dinner", "sleep",
] as const;

export const BAG_TYPES = [
  { key: "checked", label: "Checked Bag" },
  { key: "carryon", label: "Carry-on" },
  { key: "backpack", label: "Backpack" },
  { key: "duffel", label: "Duffel" },
  { key: "personal", label: "Personal Item" },
  { key: "golf", label: "Golf Travel Bag" },
] as const;

export const COVER_COLORS = ["amber", "teal", "terracotta", "sage", "indigo"] as const;

export function formatDateRange(start: string, end: string): string {
  const s = new Date(start + "T00:00:00");
  const e = new Date(end + "T00:00:00");
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
  const sameYear = s.getFullYear() === e.getFullYear();
  const fmt: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  const yfmt: Intl.DateTimeFormatOptions = { year: "numeric" };
  if (sameMonth) {
    return `${s.toLocaleDateString("en-US", fmt)} – ${e.getDate()}, ${e.toLocaleDateString("en-US", yfmt)}`;
  }
  if (sameYear) {
    return `${s.toLocaleDateString("en-US", fmt)} – ${e.toLocaleDateString("en-US", fmt)}, ${e.toLocaleDateString("en-US", yfmt)}`;
  }
  return `${s.toLocaleDateString("en-US", { ...fmt, year: "numeric" })} – ${e.toLocaleDateString("en-US", { ...fmt, year: "numeric" })}`;
}

export function dayCount(start: string, end: string): number {
  const s = new Date(start + "T00:00:00Z").getTime();
  const e = new Date(end + "T00:00:00Z").getTime();
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function daysUntil(start: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const s = new Date(start + "T00:00:00").getTime();
  return Math.round((s - today.getTime()) / 86400000);
}

export function tripStatusBadge(trip: Trip): { label: string; tone: "neutral" | "warn" | "ok" | "muted" } {
  const days = daysUntil(trip.startDate);
  if (trip.status === "complete") return { label: "Complete", tone: "muted" };
  if (trip.status === "active") return { label: "On the road", tone: "ok" };
  if (days < 0) return { label: "Complete", tone: "muted" };
  if (days <= 7) return { label: `Packing · ${days}d`, tone: "warn" };
  return { label: `Planning · ${days}d`, tone: "neutral" };
}

export function tripDays(trip: Trip): string[] {
  const out: string[] = [];
  const s = new Date(trip.startDate + "T00:00:00Z");
  const e = new Date(trip.endDate + "T00:00:00Z");
  for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function packedPct(items: Item[]): number {
  if (items.length === 0) return 0;
  return Math.round((items.filter(i => i.packed).length / items.length) * 100);
}

export function parseTravelers(json: string): string[] {
  try { return JSON.parse(json) as string[]; } catch { return []; }
}
export function parseItemIds(json: string): number[] {
  try { return JSON.parse(json) as number[]; } catch { return []; }
}
