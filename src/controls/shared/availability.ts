// Open Field Service · availability code (BL13.1–BL13.8).
// One shared library for the schedule board, the work hours editor and the resource work
// hours calendar, so all three agree (D04). It runs in the browser, stores nothing and has
// no plugin or flow. Times are kept as epoch milliseconds (real moments) once converted.

import { DATAVERSE_TIME_ZONES } from "./timezones";

// ---------- Types ----------

/** A date without time, "YYYY-MM-DD". */
export type DateKey = string;
/** A wall-clock date and time without time zone, "YYYY-MM-DDTHH:mm" (time zone independent columns). */
export type LocalDateTime = string;

export interface CalendarRule {
  startDay: number;
  endDay?: number | null;
  /** Minutes after midnight, from the Time of Day choice (value − prefix). */
  startMinutes: number;
  endMinutes: number;
  active?: boolean;
}

export interface Template {
  id: string;
  name: string;
  repeatEveryDays: number;
  cycleStart: DateKey;
  closureCalendarId?: string | null;
  rules: CalendarRule[];
}

export interface Assignment {
  templateId: string;
  startDate: DateKey;
  endDate?: DateKey | null;
  /** ISO timestamp, to break ties between equal Start Dates (BL13.1). */
  createdOn: string;
  active?: boolean;
}

export interface Closure { calendarId: string; name: string; start: LocalDateTime; end: LocalDateTime; active?: boolean }
export interface TimeOff { name: string; start: LocalDateTime; end: LocalDateTime; active?: boolean }
export interface Booking { start: number; end: number; canceled?: boolean; id?: string }

export interface Interval { start: number; end: number }
export interface LabeledInterval extends Interval { label: string }
export interface ClosureInterval extends LabeledInterval { calendarId: string }

export interface ResourceData {
  /** Dataverse time zone code of the resource (ofs_timezone). */
  timeZoneCode: number;
  assignments: Assignment[];
  templates: Map<string, Template>;
  closures: Closure[];
  timeOff: TimeOff[];
  bookings: Booking[];
}

// ---------- Dates ----------

const DAY_MS = 86400000;

/** Days since 1970-01-01 for a DateKey. */
export function dayNumber(date: DateKey): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): DateKey {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(date: DateKey, days: number): DateKey {
  return fromDayNumber(dayNumber(date) + days);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(date: DateKey): number {
  return new Date(dayNumber(date) * DAY_MS).getUTCDay();
}

// ---------- BL13.4 · local times to real moments ----------

export function ianaZone(timeZoneCode: number): string {
  const zone = DATAVERSE_TIME_ZONES[timeZoneCode];
  if (!zone) throw new Error(`Unknown Dataverse time zone code ${timeZoneCode}`);
  return zone;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    formatters.set(zone, f);
  }
  return f;
}

/** The zone's offset from UTC in minutes at a moment. */
export function offsetMinutes(instant: number, zone: string): number {
  const parts = Object.fromEntries(formatter(zone).formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60000);
}

/**
 * The moment of a wall-clock time in a zone. A time that doesn't exist (the clocks go
 * forward) moves forward one hour; a time that occurs twice (the clocks go back) uses the
 * first occurrence (BL13.4).
 */
export function localToInstant(date: DateKey, minutes: number, zone: string): number {
  const wall = dayNumber(date) * DAY_MS + minutes * 60000; // the wall time read as if it were UTC
  const candidates = new Set<number>();
  for (const probe of [wall - DAY_MS / 2, wall, wall + DAY_MS / 2]) {
    candidates.add(wall - offsetMinutes(probe, zone) * 60000);
  }
  const matching = [...candidates].filter((c) => c + offsetMinutes(c, zone) * 60000 === wall).sort((a, b) => a - b);
  if (matching.length) return matching[0]; // first occurrence when it occurs twice
  // Doesn't exist: the clocks went forward. Use the same wall time one hour later.
  return localToInstant(date, minutes + 60, zone);
}

/** A time zone independent "YYYY-MM-DDTHH:mm" in the resource's zone. */
export function localDateTimeToInstant(value: LocalDateTime, zone: string): number {
  const [date, time = "00:00"] = value.split("T");
  const [h, m] = time.split(":").map(Number);
  return localToInstant(date, h * 60 + m, zone);
}

/** The local calendar date of a moment in a zone. */
export function localDate(instant: number, zone: string): DateKey {
  return new Date(instant + offsetMinutes(instant, zone) * 60000).toISOString().slice(0, 10);
}

/** The local wall-clock time of a moment in a zone as "HH:mm", as a time input wants it: never the user's own format. */
export function localTime(instant: number, zone: string): string {
  return new Date(instant + offsetMinutes(instant, zone) * 60000).toISOString().slice(11, 16);
}

// ---------- BL13.1 · which template applies ----------

export function assignmentFor(assignments: Assignment[], date: DateKey): Assignment | null {
  const d = dayNumber(date);
  const candidates = assignments.filter((a) => a.active !== false
    && dayNumber(a.startDate) <= d && (!a.endDate || dayNumber(a.endDate) >= d));
  if (!candidates.length) return null;
  candidates.sort((a, b) => dayNumber(b.startDate) - dayNumber(a.startDate) || b.createdOn.localeCompare(a.createdOn));
  return candidates[0];
}

// ---------- BL13.2 · the cycle day ----------

export function cycleDay(template: Template, date: DateKey): number {
  const n = Math.max(1, template.repeatEveryDays);
  const diff = dayNumber(date) - dayNumber(template.cycleStart);
  return (((diff % n) + n) % n) + 1;
}

// ---------- BL13.3 · blocks for a date ----------

/** True when a rule covers a cycle day, with wrap-around past the end of the cycle. */
export function ruleCoversDay(rule: CalendarRule, day: number, cycleLength: number): boolean {
  if (rule.active === false) return false;
  const start = rule.startDay;
  const end = rule.endDay ?? rule.startDay;
  if (start > cycleLength) return false; // day numbers above Repeats Every are ignored
  if (end >= start) return day >= start && day <= Math.min(end, cycleLength);
  return day >= start || day <= end; // wraps
}

/** Local working blocks starting on a date, as [start, end) minutes from that date's midnight (end may exceed 1440). */
export function localBlocks(template: Template, date: DateKey): Array<[number, number]> {
  const day = cycleDay(template, date);
  const blocks: Array<[number, number]> = [];
  for (const r of template.rules) {
    if (!ruleCoversDay(r, day, template.repeatEveryDays)) continue;
    const end = r.endMinutes <= r.startMinutes ? r.endMinutes + 1440 : r.endMinutes; // ends the next day
    blocks.push([r.startMinutes, end]);
  }
  blocks.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const b of blocks) {
    const last = merged[merged.length - 1];
    if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]);
    else merged.push([b[0], b[1]]);
  }
  return merged;
}

// ---------- Interval arithmetic ----------

export function mergeIntervals<T extends Interval>(list: T[]): Interval[] {
  const sorted = list.filter((i) => i.end > i.start).map((i) => ({ start: i.start, end: i.end })).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

export function subtractIntervals(from: Interval[], remove: Interval[]): Interval[] {
  const cut = mergeIntervals(remove);
  const out: Interval[] = [];
  for (const f of mergeIntervals(from)) {
    let pieces: Interval[] = [{ ...f }];
    for (const r of cut) {
      pieces = pieces.flatMap((p) => {
        if (r.end <= p.start || r.start >= p.end) return [p];
        const res: Interval[] = [];
        if (r.start > p.start) res.push({ start: p.start, end: r.start });
        if (r.end < p.end) res.push({ start: r.end, end: p.end });
        return res;
      });
    }
    out.push(...pieces);
  }
  return out;
}

export function clip(list: Interval[], range: Interval): Interval[] {
  return list.map((i) => ({ start: Math.max(i.start, range.start), end: Math.min(i.end, range.end) })).filter((i) => i.end > i.start);
}

export const totalMinutes = (list: Interval[]) => mergeIntervals(list).reduce((s, i) => s + (i.end - i.start) / 60000, 0);

// ---------- BL13.1–BL13.8 · a resource's time ----------

export interface ResourceTime {
  /** Working time from the templates, before closures and time off. */
  working: Interval[];
  closures: ClosureInterval[];
  timeOff: LabeledInterval[];
  /** Working time minus closures and time off. */
  available: Interval[];
  /** Available time minus bookings (BL13.8). */
  free: Interval[];
  /** Overlapping bookings: the resource is overbooked there (BL13.7). */
  overbooked: Interval[];
}

/** The resource's time between two moments. */
export function resourceTime(data: ResourceData, range: Interval): ResourceTime {
  const zone = ianaZone(data.timeZoneCode);
  const firstDay = addDays(localDate(range.start, zone), -1); // night shifts from the day before
  const lastDay = localDate(range.end, zone);

  // Each block remembers its template's closure calendar: a closure removes time only from
  // templates that use its calendar (BL13.5), even when the template changes inside the range.
  const working: Array<Interval & { calendarId: string | null }> = [];
  const closureCalendars = new Set<string>();
  for (let d = firstDay; dayNumber(d) <= dayNumber(lastDay); d = addDays(d, 1)) {
    const assignment = assignmentFor(data.assignments, d);
    if (!assignment) continue; // no working hours, but still bookable (D09)
    const template = data.templates.get(assignment.templateId);
    if (!template) continue;
    if (template.closureCalendarId) closureCalendars.add(template.closureCalendarId);
    for (const [s, e] of localBlocks(template, d)) {
      const startDay = addDays(d, Math.floor(s / 1440));
      const endDay = addDays(d, Math.floor(e / 1440));
      working.push({ start: localToInstant(startDay, s % 1440, zone), end: localToInstant(endDay, e % 1440, zone), calendarId: template.closureCalendarId ?? null });
    }
  }
  const workingClipped = clip(mergeIntervals(working), range);

  // BL13.5: closures of the calendars used by the templates in the range.
  const closures: ClosureInterval[] = data.closures
    .filter((c) => c.active !== false && closureCalendars.has(c.calendarId))
    .map((c) => ({ label: c.name, calendarId: c.calendarId, start: localDateTimeToInstant(c.start, zone), end: localDateTimeToInstant(c.end, zone) }))
    .filter((c) => c.end > range.start && c.start < range.end);
  const afterClosures: Interval[] = [];
  for (const calendarId of new Set(working.map((w) => w.calendarId))) {
    const blocks = clip(mergeIntervals(working.filter((w) => w.calendarId === calendarId)), range);
    afterClosures.push(...(calendarId ? subtractIntervals(blocks, closures.filter((c) => c.calendarId === calendarId)) : blocks));
  }
  // BL13.6: active time off counts at once.
  const timeOff: LabeledInterval[] = data.timeOff
    .filter((t) => t.active !== false)
    .map((t) => ({ label: t.name, start: localDateTimeToInstant(t.start, zone), end: localDateTimeToInstant(t.end, zone) }))
    .filter((t) => t.end > range.start && t.start < range.end);

  const available = subtractIntervals(mergeIntervals(afterClosures), timeOff);
  // BL13.7: bookings take up time, except canceled ones.
  const live = data.bookings.filter((b) => !b.canceled && b.end > range.start && b.start < range.end);
  const free = subtractIntervals(available, live);
  const overbooked: Interval[] = [];
  const sorted = [...live].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j].start < sorted[i].end; j++) {
      overbooked.push({ start: sorted[j].start, end: Math.min(sorted[i].end, sorted[j].end) });
    }
  }
  return { working: workingClipped, closures, timeOff, available, free, overbooked: mergeIntervals(overbooked) };
}

/** Free slots of at least a duration, for Find availability (BL13.11, BL15.11). */
export function freeSlots(time: ResourceTime, minutes: number): Interval[] {
  return time.free.filter((i) => (i.end - i.start) / 60000 >= minutes);
}

/** Time of Day choice value → minutes after midnight (D03). */
export const minutesFromChoice = (value: number, prefix = 583120000) => value - prefix;
