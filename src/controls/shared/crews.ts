// Open Field Service · crews (D46, BL20). Pure functions on plain data: who is on a crew on a day,
// a crew's working and free time from its members, the crew bars on the board, and the membership
// rows the crew planner writes. Tested without Dataverse or a browser.

import { addDays, localDate, localToInstant, mergeIntervals, subtractIntervals, type DateKey, type Interval } from "./availability";

export const PREFIX = 583120000;
/** Bookable Resource · Resource Type = Crew (added after the first six labels). */
export const CREW_TYPE = PREFIX + 6;
/** Bookable Resource Group · Crew Member Type. */
export const LEADER = PREFIX;
export const MEMBER = PREFIX + 1;

/** One membership row: a member on a crew from and to a day. Empty dates are open. */
export interface Membership {
  id: string;
  crewId: string;
  memberId: string;
  memberName: string;
  from: DateKey | null;
  to: DateKey | null;
  leader: boolean;
}

/** BL20.2: the row covers the day. DateKeys (YYYY-MM-DD) compare as text. */
export const covers = (m: Pick<Membership, "from" | "to">, day: DateKey) => (!m.from || m.from <= day) && (!m.to || m.to >= day);

/** BL20.2: the members on a crew on a day, each once, the leader first, then by name. */
export function membersOn(list: Membership[], crewId: string, day: DateKey): Membership[] {
  const byMember = new Map<string, Membership>();
  for (const m of list) {
    if (m.crewId !== crewId || !covers(m, day)) continue;
    const seen = byMember.get(m.memberId);
    if (!seen || (m.leader && !seen.leader)) byMember.set(m.memberId, m);
  }
  return [...byMember.values()].sort((a, b) => Number(b.leader) - Number(a.leader) || a.memberName.localeCompare(b.memberName));
}

/** The members on a crew on any of the days, leader first, then by name (the board's expanded crew row). */
export function membersDuring(list: Membership[], crewId: string, days: DateKey[]): Membership[] {
  const byMember = new Map<string, Membership>();
  for (const d of days) for (const m of membersOn(list, crewId, d)) {
    const seen = byMember.get(m.memberId);
    if (!seen || (m.leader && !seen.leader)) byMember.set(m.memberId, m);
  }
  return [...byMember.values()].sort((a, b) => Number(b.leader) - Number(a.leader) || a.memberName.localeCompare(b.memberName));
}

/** Time in both lists. */
export function intersect(a: Interval[], b: Interval[]): Interval[] {
  if (!a.length || !b.length) return [];
  const hull = { start: Math.min(...a.map((i) => i.start), ...b.map((i) => i.start)), end: Math.max(...a.map((i) => i.end), ...b.map((i) => i.end)) };
  return subtractIntervals(mergeIntervals(a), subtractIntervals([hull], mergeIntervals(b)));
}

/** The days a range touches, on a zone's calendar. */
export function daysOf(range: Interval, zone: string): DateKey[] {
  const out: DateKey[] = [];
  const last = localDate(range.end - 1, zone);
  for (let d = localDate(range.start, zone); d <= last; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * BL20.4, BL20.7: a crew has no work hours of its own. On each day, it is working when every member on
 * it that day is working, and free when every one of them is free. A day with no members has no time.
 * A member whose time isn't known counts as not working. Days are the crew's own (its time zone).
 */
export function crewTime(crewId: string, list: Membership[], times: Map<string, { available: Interval[]; free: Interval[] }>, range: Interval, zone: string): { available: Interval[]; free: Interval[] } {
  const available: Interval[] = [];
  const free: Interval[] = [];
  for (const day of daysOf(range, zone)) {
    const members = membersOn(list, crewId, day);
    if (!members.length) continue;
    const whole = [{ start: Math.max(range.start, localToInstant(day, 0, zone)), end: Math.min(range.end, localToInstant(addDays(day, 1), 0, zone)) }];
    let a: Interval[] = whole, f: Interval[] = whole;
    for (const m of members) {
      const t = times.get(m.memberId);
      a = t ? intersect(a, t.available) : [];
      f = t ? intersect(f, t.free) : [];
    }
    available.push(...a);
    free.push(...f);
  }
  return { available: mergeIntervals(available), free: mergeIntervals(free) };
}

/**
 * BL20.7: a member's time as the crew sees it. A member with no work hours at all, such as a truck or a
 * tool, counts as always available, less its time off; anyone with work hours keeps their own time.
 */
export function memberTime(time: { available: Interval[]; free: Interval[]; timeOff: Interval[] }, hasWorkHours: boolean, range: Interval, bookings: Interval[]): { available: Interval[]; free: Interval[] } {
  if (hasWorkHours) return { available: time.available, free: time.free };
  const available = subtractIntervals([range], mergeIntervals(time.timeOff));
  return { available, free: subtractIntervals(available, mergeIntervals(bookings)) };
}

/** A crew's job on the board: its members' bookings with the crew, for one requirement and start (BL20.4). */
export interface CrewBar<B> { id: string; crewId: string; requirementId: string | null; start: number; end: number; bookings: B[] }
export const BAR_PREFIX = "crew:";
export const isBarId = (id: string) => id.startsWith(BAR_PREFIX);

/** BL20.4: groups a crew's bookings into bars by requirement and start; a bar ends at the latest end. */
export function crewBars<B extends { id: string; crewId: string | null; requirementId: string | null; start: number; end: number }>(bookings: B[], crewId: string): CrewBar<B>[] {
  const bars = new Map<string, CrewBar<B>>();
  for (const b of bookings) {
    if (b.crewId !== crewId) continue;
    const key = `${b.requirementId ?? ""}|${b.start}`;
    const bar = bars.get(key);
    if (bar) { bar.bookings.push(b); bar.end = Math.max(bar.end, b.end); }
    else bars.set(key, { id: `${BAR_PREFIX}${crewId}:${b.requirementId ?? ""}:${b.start}`, crewId, requirementId: b.requirementId, start: b.start, end: b.end, bookings: [b] });
  }
  return [...bars.values()].sort((a, b) => a.start - b.start);
}

/**
 * BL20.5: where each booking of a bar goes when the bar changes. Moving changes start and end by the
 * same amount; dragging the bar's start or end changes every booking's start or end by that amount.
 * Each booking keeps at least 15 minutes.
 */
export function barChanges<B extends { id: string; start: number; end: number }>(bar: { start: number; end: number; bookings: B[] }, start: number, end: number): { id: string; start: number; end: number }[] {
  const ds = start - bar.start, de = end - bar.end;
  return bar.bookings.map((b) => {
    const s = b.start + ds;
    return { id: b.id, start: s, end: Math.max(s + 15 * 60000, b.end + de) };
  });
}

// ---------- Crew planner (BL20.8): membership rows ----------

export type MembershipOp =
  | { kind: "create"; crewId: string; memberId: string; from: DateKey | null; to: DateKey | null; leader: boolean }
  | { kind: "update"; id: string; from: DateKey | null; to: DateKey | null }
  | { kind: "delete"; id: string };

/**
 * Puts a member on a crew for a day. A row ending the day before or starting the day after grows to
 * cover it, and two rows that then touch become one, so consecutive days are one row with From and To.
 */
export function assignOps(list: Membership[], crewId: string, memberId: string, day: DateKey, leader = false): MembershipOp[] {
  const rows = list.filter((m) => m.crewId === crewId && m.memberId === memberId);
  if (rows.some((m) => covers(m, day))) return [];
  const before = rows.find((m) => m.to === addDays(day, -1));
  const after = rows.find((m) => m.from === addDays(day, 1));
  if (before && after) return [{ kind: "update", id: before.id, from: before.from, to: after.to }, { kind: "delete", id: after.id }];
  if (before) return [{ kind: "update", id: before.id, from: before.from, to: day }];
  if (after) return [{ kind: "update", id: after.id, from: day, to: after.to }];
  return [{ kind: "create", crewId, memberId, from: day, to: day, leader }];
}

/** Takes a member off a crew for a day: the row shrinks, goes, or splits around the day. */
export function removeOps(list: Membership[], crewId: string, memberId: string, day: DateKey): MembershipOp[] {
  const row = list.find((m) => m.crewId === crewId && m.memberId === memberId && covers(m, day));
  if (!row) return [];
  if (row.from === day && row.to === day) return [{ kind: "delete", id: row.id }];
  if (row.from === day) return [{ kind: "update", id: row.id, from: addDays(day, 1), to: row.to }];
  if (row.to === day) return [{ kind: "update", id: row.id, from: row.from, to: addDays(day, -1) }];
  return [
    { kind: "update", id: row.id, from: row.from, to: addDays(day, -1) },
    { kind: "create", crewId, memberId, from: addDays(day, 1), to: row.to, leader: row.leader },
  ];
}

/** The rows after some operations; new rows get ids from `newId`. */
export function applyOps(list: Membership[], ops: MembershipOp[], newId: () => string, nameOf: (memberId: string) => string = () => ""): Membership[] {
  let out = list.map((m) => ({ ...m }));
  for (const op of ops) {
    if (op.kind === "delete") out = out.filter((m) => m.id !== op.id);
    else if (op.kind === "update") out = out.map((m) => (m.id === op.id ? { ...m, from: op.from, to: op.to } : m));
    else out.push({ id: newId(), crewId: op.crewId, memberId: op.memberId, memberName: nameOf(op.memberId), from: op.from, to: op.to, leader: op.leader });
  }
  return out;
}

/** BL20.8: members on two or more crews on the same day. */
export function doubleBooked(list: Membership[], day: DateKey): Set<string> {
  const crews = new Map<string, Set<string>>();
  for (const m of list) if (covers(m, day)) crews.set(m.memberId, (crews.get(m.memberId) ?? new Set()).add(m.crewId));
  return new Set([...crews].filter(([, c]) => c.size > 1).map(([id]) => id));
}
