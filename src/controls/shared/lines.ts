// Open Field Service · helpers for the Work Order Lines control (D49): service tasks, products and
// services on the booking and the technician's work order. No platform calls, so they can be tested.

/** Line Status (D20): project choice values. */
export const ESTIMATED = 583120000;
export const USED = 583120001;
/** Field Service Product Type (D20). */
export const PRODUCT_TYPES = { inventory: 583120000, nonInventory: 583120001, service: 583120002 };

/** "1 h 30 min", "45 min", "2 h"; empty for no duration. */
export function durationText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "";
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** Minutes in one step of a service's − / + buttons. */
export const DURATION_STEP = 30;

/** One step of a duration's − / + buttons: to the next or previous half hour, never below 0. */
export function stepDuration(minutes: number | null | undefined, step: 1 | -1, size = DURATION_STEP): number {
  const m = Math.max(0, Math.round(minutes ?? 0));
  return step > 0 ? Math.floor(m / size) * size + size : Math.max(0, Math.ceil(m / size) * size - size);
}

/** A duration as hours for typing, such as "3.5" or "3,5" in the user's number format. */
export function hoursText(minutes: number | null | undefined, locale?: string): string {
  if (minutes === null || minutes === undefined) return "";
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(minutes / 60);
}

/**
 * A duration as typed: hours ("4", "4,5", "4.5"), hours and minutes ("4:30", "4 h 30", "4 h 30 min")
 * or minutes ("45 min"). Returns whole minutes, or an error to show.
 */
export function parseDuration(text: string): { value: number } | { error: string } {
  const t = text.trim().toLowerCase().replace(",", ".");
  const error = { error: "Enter a duration, such as 4, 4.5, 4:30 or 45 min." };
  let m: RegExpExecArray | null;
  let minutes: number;
  if ((m = /^(\d+(?:\.\d*)?|\.\d+)\s*(h|hr|hrs|hour|hours)?$/.exec(t))) minutes = Number(m[1]) * 60;
  else if ((m = /^(\d+):([0-5]\d)$/.exec(t))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(\d+)\s*(?:m|min|mins|minutes)?$/.exec(t))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(\d+)\s*(?:m|min|mins|minutes)$/.exec(t))) minutes = Number(m[1]);
  else return error;
  return Number.isFinite(minutes) ? { value: Math.round(minutes) } : error;
}

/** Decimal places in a number as typed or stored. */
export function decimalPlaces(value: number): number {
  const text = String(value);
  if (/e-/i.test(text)) return Number(text.split(/e-/i)[1]);
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : text.length - dot - 1;
}

/**
 * A quantity as the technician typed it (comma or point), checked against the product's Decimals
 * Supported (BL08.4). Returns the number, or an error to show.
 */
export function parseQuantity(text: string, decimals: number): { value: number } | { error: string } {
  const clean = text.trim().replace(",", ".");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return { error: "Enter a quantity." };
  const value = Number(clean);
  if (decimalPlaces(value) > decimals) {
    return { error: decimals === 0 ? "This product takes whole numbers only." : `This product allows at most ${decimals} decimal places.` };
  }
  return { value };
}

/** One step of the − / + buttons: whole steps, never below 0, keeping a fraction's own decimals. */
export function stepQuantity(value: number, step: 1 | -1): number {
  const next = value + step;
  if (next < 0) return 0;
  const places = decimalPlaces(value);
  return places ? Number(next.toFixed(places)) : next;
}

/** A quantity for display, with the decimals it has, in the user's number format. */
export function quantityText(value: number | null | undefined, locale?: string): string {
  if (value === null || value === undefined) return "";
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 5 }).format(value);
}

export interface Pickable { id: string; name: string; number?: string }

/** The add panel's search: every word must be in the name or the product number, any case. */
export function matches(item: Pickable, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = `${item.name} ${item.number ?? ""}`.toLowerCase();
  return words.every((w) => text.includes(w));
}

/** The header's count: "2 of 4 done" for tasks, "1 of 3 used" for products and services. */
export function progressText(done: number, total: number, kind: "tasks" | "products" | "services"): string {
  if (!total) return "";
  return `${done} of ${total} ${kind === "tasks" ? "done" : "used"}`;
}

/** A task is done at 100 % Complete (Work Order Service Task specification). */
export const isDone = (percentComplete: number | null | undefined): boolean => (percentComplete ?? 0) >= 100;
