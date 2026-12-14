// Open Field Service · the day cells of the resource work hours calendar (D03, BL13).
// Pure functions on top of the availability code, so they can be tested without Dataverse.
// A day shows the blocks that start on it (BL13.3), less closures (BL13.5) and time off (BL13.6),
// on the resource's own clock (BL13.4). The control shows one month at a time (monthWeeks).

import {
  addDays, assignmentFor, clip, cycleDay, dayNumber, localBlocks, localToInstant, mergeIntervals, offsetMinutes, weekday,
  type Assignment, type Closure, type DateKey, type Interval, type ResourceTime, type Template, type TimeOff,
} from "./availability";

const DAY_MS = 86400000;

export type CellKind = "work" | "off" | "closed" | "away" | "none";
export interface CalendarData { assignments: Assignment[]; templates: Map<string, Template>; closures: Closure[]; timeOff: TimeOff[] }
export interface DayCell {
  date: DateKey;
  text: string;
  kind: CellKind;
  /** Available minutes: working time less closures and time off. */
  minutes: number;
  /** Working minutes from the template, before closures and time off. */
  planned: number;
  /** On a working day, what takes part of it: a closure, time off or both. */
  marks: Array<"closed" | "away">;
  template: Template | null;
  cycleDay: number | null;
  /** Names of the closures and time off that take time from the day. */
  reasons: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");
/** "07" for 07:00, "07:30" for 07:30, "24" for the end of the day. */
export const shortTime = (m: number) => (m === 1440 ? "24" : m % 60 ? `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}` : pad(Math.floor((m % 1440) / 60)));

/** Minutes from midnight of a date to a moment, on the resource's clock; a time the next day shows as that morning's time. */
export function clockMinutes(instant: number, date: DateKey, zone: string): number {
  const wall = instant + offsetMinutes(instant, zone) * 60000;
  const day = Math.floor(wall / DAY_MS);
  const minutes = (day - dayNumber(date)) * 1440 + Math.round((wall - day * DAY_MS) / 60000);
  return minutes > 1440 ? minutes - 1440 : minutes;
}

const unique = (list: { label: string }[]) => [...new Set(list.map((x) => x.label))];

/** One day of the calendar. `time` is resourceTime for a range that includes the day and the night after it. */
export function dayCell(date: DateKey, zone: string, time: ResourceTime, data: CalendarData): DayCell {
  const assignment = assignmentFor(data.assignments, date);
  const template = assignment ? data.templates.get(assignment.templateId) ?? null : null;
  if (!template) return { date, text: "–", kind: "none", minutes: 0, planned: 0, marks: [], template: null, cycleDay: null, reasons: [] };
  const base = { date, template, cycleDay: cycleDay(template, date) };
  const blocks: Interval[] = localBlocks(template, date).map(([s, e]) => ({
    start: localToInstant(addDays(date, Math.floor(s / 1440)), s % 1440, zone),
    end: localToInstant(addDays(date, Math.floor(e / 1440)), e % 1440, zone),
  }));
  if (!blocks.length) return { ...base, text: "off", kind: "off", minutes: 0, planned: 0, marks: [], reasons: [] };
  const planned = mergeIntervals(blocks).reduce((sum, i) => sum + (i.end - i.start) / 60000, 0);
  const span = (list: Interval[]) => mergeIntervals(list).map((i) => `${shortTime(clockMinutes(i.start, date, zone))}–${shortTime(clockMinutes(i.end, date, zone))}`).join(", ");
  const overlaps = (i: Interval) => blocks.some((b) => i.start < b.end && i.end > b.start);
  const closures = time.closures.filter((c) => c.calendarId === template.closureCalendarId && overlaps(c));
  const timeOff = time.timeOff.filter(overlaps);
  const closed = unique(closures);
  const away = unique(timeOff);
  const reasons = [...closed, ...away];
  const open = mergeIntervals(blocks.flatMap((b) => clip(time.available, b)));
  const minutes = open.reduce((sum, i) => sum + (i.end - i.start) / 60000, 0);
  if (!open.length) {
    if (closed.length) return { ...base, text: `Closed: ${closed.join(", ")}`, kind: "closed", minutes: 0, planned, marks: [], reasons };
    if (away.length) return { ...base, text: `Time off: ${away.join(", ")}`, kind: "away", minutes: 0, planned, marks: [], reasons };
    return { ...base, text: "off", kind: "off", minutes: 0, planned, marks: [], reasons };
  }
  // Part of the day is closed or off: say when, on the resource's clock. The names are in the tooltip.
  const parts: string[] = [];
  const marks: DayCell["marks"] = [];
  const closedSpan = span(blocks.flatMap((b) => clip(closures, b)));
  const awaySpan = span(blocks.flatMap((b) => clip(timeOff, b)));
  if (closedSpan) { parts.push(`Closed ${closedSpan}`); marks.push("closed"); }
  if (awaySpan) { parts.push(`Time off ${awaySpan}`); marks.push("away"); }
  return { ...base, text: [span(open), ...parts].join(" · "), kind: "work", minutes, planned, marks, reasons };
}

/** "Standard week DK", or "Offshore A, Standard week DK from 1 Apr" when the template changes during the week. */
export function templateText(cells: DayCell[], dateLabel: (d: DateKey) => string): string {
  const parts: { name: string | null; from: DateKey; until: DateKey }[] = [];
  for (const c of cells) {
    const name = c.template?.name ?? null;
    const last = parts[parts.length - 1];
    if (last && last.name === name) { last.until = c.date; continue; }
    parts.push({ name, from: c.date, until: c.date });
  }
  if (parts.length === 1) return parts[0].name ?? "No assignment";
  return parts.map((p, i) => {
    if (p.name === null) return i === 0 ? `None until ${dateLabel(p.until)}` : `None from ${dateLabel(p.from)}`;
    return i === 0 ? p.name : `${p.name} from ${dateLabel(p.from)}`;
  }).join(", ");
}

/** The ISO 8601 week number of a date: the week of its Thursday, counted from the year's first Thursday. */
export function isoWeek(date: DateKey): number {
  const thursday = addDays(date, 3 - ((weekday(date) + 6) % 7));
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor((dayNumber(thursday) - dayNumber(jan1)) / 7) + 1;
}

/**
 * The weeks of one month for the calendar (C1): rows of seven days that start on the user's first
 * day of the week (0 = Sunday … 6 = Saturday). Days outside the month are null, so the month starts
 * on the 1st, whatever day of the week that is.
 */
export function monthWeeks(firstOfMonth: DateKey, firstDayOfWeek: number): Array<Array<DateKey | null>> {
  const month = firstOfMonth.slice(0, 7);
  let day = addDays(firstOfMonth, -((weekday(firstOfMonth) - firstDayOfWeek + 7) % 7));
  const weeks: Array<Array<DateKey | null>> = [];
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => { const d = addDays(day, i); return d.slice(0, 7) === month ? d : null; }));
    day = addDays(day, 7);
  } while (day.slice(0, 7) === month);
  return weeks;
}

/** The first day of the month `offset` months after the month of `date`. */
export function monthStart(date: DateKey, offset: number): DateKey {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + offset;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}
