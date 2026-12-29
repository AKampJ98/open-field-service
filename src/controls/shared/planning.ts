// Open Field Service · flexible planning (D52, BL21).
// One shared library for the schedule board and the technician's My work screen: the suggested order,
// travel, each day's load and when a job would be done (Assign ranks the technicians by it). It stores
// nothing: the plan is worked out every time from the jobs, the resource's working time and its bookings.
// Neither screen puts assigned jobs on days: they aren't booked (owner, 18 December 2026).

import { type DateKey, type Interval, type ResourceTime, localDate, localToInstant, addDays, dayNumber, mergeIntervals, subtractIntervals, clip } from "./availability";

const MINUTE = 60000;

// ---------- Travel (BL21.11) ----------

export interface TravelSettings {
  /** Calculate Travel in Field Service Settings: off, nothing shows or counts travel. */
  on: boolean;
  detour: number;
  startupMinutes: number;
  speedNear: number;
  speedFar: number;
  /** Minutes counted before a job whose location isn't known. */
  allowanceMinutes: number;
  /** Azure Maps Drive Times (BL21.19): a visit's saved drive counts instead of the estimate. */
  routes: boolean;
}

export const DEFAULT_TRAVEL: TravelSettings = { on: false, detour: 1.3, startupMinutes: 5, speedNear: 40, speedFar: 90, allowanceMinutes: 30, routes: false };

const numberOr = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : fallback;

/** The travel settings from the Field Service Settings row; empty numbers take the defaults. */
export function travelSettings(row: Record<string, unknown> | null | undefined): TravelSettings {
  if (!row) return { ...DEFAULT_TRAVEL };
  return {
    on: row.ofs_calculatetravel === true,
    detour: numberOr(row.ofs_traveldetourfactor, DEFAULT_TRAVEL.detour, 1, 3),
    startupMinutes: numberOr(row.ofs_travelstartupminutes, DEFAULT_TRAVEL.startupMinutes, 0, 120),
    speedNear: numberOr(row.ofs_travelspeednear, DEFAULT_TRAVEL.speedNear, 5, 200),
    speedFar: numberOr(row.ofs_travelspeedfar, DEFAULT_TRAVEL.speedFar, 5, 200),
    allowanceMinutes: numberOr(row.ofs_travelallowance, DEFAULT_TRAVEL.allowanceMinutes, 0, 480),
    routes: row.ofs_azuremapsdrivetimes === true,
  };
}
export const TRAVEL_SETTING_COLUMNS = ["ofs_calculatetravel", "ofs_traveldetourfactor", "ofs_travelstartupminutes", "ofs_travelspeednear", "ofs_travelspeedfar", "ofs_travelallowance", "ofs_azuremapsdrivetimes"];

export interface Point { lat: number; lon: number }

/** A point from two columns, or null when either is empty or out of range. */
export function pointOf(lat: unknown, lon: unknown): Point | null {
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}

/** Straight-line distance in km (haversine). */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Trip {
  minutes: number;
  /** Road km (straight line × detour), or null when a location isn't known. */
  km: number | null;
  /** True when the job's location isn't known and the allowance was used. */
  allowance: boolean;
  /** True for a real drive from Azure Maps (BL21.19), not an estimate. */
  route?: boolean;
}

/** BL21.19: the drive to a visit from Azure Maps, saved on its booking. */
export interface SavedDrive { minutes: number; km: number | null }
export const SAVED_DRIVE_COLUMNS = ["ofs_estimatedtravelduration", "ofs_estimatedtraveldistance"];

/** The drive saved on a booking row, or null when it has none: then the estimate counts. */
export function savedDrive(row: Record<string, unknown>): SavedDrive | null {
  const minutes = row.ofs_estimatedtravelduration, km = row.ofs_estimatedtraveldistance;
  return typeof minutes === "number" && minutes >= 0 ? { minutes, km: typeof km === "number" ? km : null } : null;
}

/**
 * BL21.11: the estimated drive between two places. No start (Location Agnostic, or the first job of
 * the day without a start location) is no drive. An unknown destination, or an unknown place to start
 * from, takes the allowance. Otherwise: straight line × detour factor, the first 10 km at the near
 * speed and the rest at the far speed, plus the start-up minutes. The same place is no drive.
 */
export function trip(from: Point | null | "none", to: Point | null, s: TravelSettings): Trip {
  if (!s.on || from === "none") return { minutes: 0, km: null, allowance: false };
  if (!from || !to) return { minutes: s.allowanceMinutes, km: null, allowance: true };
  const km = distanceKm(from, to) * s.detour;
  if (km < 0.1) return { minutes: 0, km: 0, allowance: false };
  const hours = Math.min(km, 10) / s.speedNear + Math.max(0, km - 10) / s.speedFar;
  return { minutes: Math.round(hours * 60 + s.startupMinutes), km, allowance: false };
}

// ---------- Who may do a job (BL21.5) ----------

export interface JobFacts {
  territoryId: string | null;
  characteristicIds: string[];
  /** Resources Restricted on the job's work order or its customer. */
  restrictedIds: string[];
}
export interface TechnicianFacts { id: string; territoryIds: string[]; characteristicIds: string[] }

/** A technician may do a job when they have all its characteristics, cover its territory (or it has none) and aren't restricted. */
export function mayDo(job: JobFacts, tech: TechnicianFacts): boolean {
  if (job.restrictedIds.includes(tech.id)) return false;
  if (job.territoryId && !tech.territoryIds.includes(job.territoryId)) return false;
  return job.characteristicIds.every((c) => tech.characteristicIds.includes(c));
}

// ---------- The suggested order (BL21.6) ----------

export interface PlanJob {
  id: string;
  /** Minutes of work still to do (the requirement's remaining duration). */
  minutes: number;
  fromDate: DateKey | null;
  toDate: DateKey | null;
  /** Priority Value: higher is more important; null counts as least. */
  priority: number | null;
  createdOn: number | null;
  location: Point | null;
}

/** Free from (BL21.7) needs at least this much unplanned time in one stretch. */
export const FREE_FROM_MINUTES = 60;

/** Half a working day: a longer job is done over several stretches of time rather than waiting for one that holds it. */
export const LONG_JOB_MINUTES = 240;

export interface FixedVisit { start: number; end: number; location: Point | null; drive?: SavedDrive | null }

export interface PlanInput {
  jobs: PlanJob[];
  /** The resource's time over the planning range, with its fixed bookings already taken out (free). */
  time: ResourceTime;
  /** Fixed bookings in the range, for travel to them and where the technician is after them. */
  visits: FixedVisit[];
  /** Start Location: null when unknown, "none" for Location Agnostic. */
  home: Point | null | "none";
  zone: string;
  now: number;
  travel: TravelSettings;
}

export interface Piece { start: number; end: number; day: DateKey }
export interface PlannedJob {
  id: string;
  /** 1 for the first job to do. */
  order: number;
  /** When work would start (after travel) and finish, as the plan fills the free time. */
  start: number;
  end: number;
  /** The work, split where the job runs over a break or into the next day. */
  pieces: Piece[];
  travel: Trip;
  travelStart: number;
  /** Finishes after its To Date: at risk. */
  late: boolean;
  /** Its To Date has passed already. */
  overdue: boolean;
}

export interface DayLoad {
  day: DateKey;
  /** Working time after closures and time off. */
  available: number;
  /** Working time lost to time off and closures. */
  off: number;
  /** Working time already gone (before now) that nothing was booked in: it can't be used any more. */
  past: number;
  /** Fixed bookings inside working time. */
  booked: number;
  /** Travel to fixed bookings and to planned jobs, inside working time. */
  travel: number;
  /** Planned work of assigned jobs. */
  assigned: number;
  /** Of that, work of jobs that will finish after their To Date. */
  late: number;
  /** Working time left. */
  free: number;
}

export interface Plan {
  jobs: PlannedJob[];
  /** Jobs that didn't fit in the range at all. */
  unplaced: string[];
  /** Free from: the first moment that starts an hour or more the plan leaves free; null when there is none in the range. */
  nextFree: number | null;
  /** Travel before each fixed booking (shown in front of it on the board). */
  visitTravel: { start: number; end: number; trip: Trip }[];
  days: Map<DateKey, DayLoad>;
}

/**
 * The order to do jobs in: overdue first, then the earliest To Date, then the highest priority, then the
 * oldest. Jobs equally due and equally important go nearest first, from where the technician will be.
 */
export function urgency(a: PlanJob, b: PlanJob, today: DateKey): number {
  const overdue = (j: PlanJob) => (j.toDate != null && dayNumber(j.toDate) < dayNumber(today) ? 0 : 1);
  return overdue(a) - overdue(b)
    || (a.toDate == null ? 1 : 0) - (b.toDate == null ? 1 : 0)
    || (a.toDate && b.toDate ? dayNumber(a.toDate) - dayNumber(b.toDate) : 0)
    || (b.priority ?? -Infinity) - (a.priority ?? -Infinity)
    || (a.createdOn ?? Infinity) - (b.createdOn ?? Infinity)
    || a.id.localeCompare(b.id);
}
const sameGroup = (a: PlanJob, b: PlanJob, today: DateKey) => {
  const due = (j: PlanJob) => (j.toDate == null ? "none" : dayNumber(j.toDate) < dayNumber(today) ? "overdue" : j.toDate);
  return due(a) === due(b) && (a.priority ?? null) === (b.priority ?? null);
};

/**
 * BL21.6: the pencil plan. Works through the jobs in the suggested order, filling the free time from
 * now on after the fixed bookings, with the travel before each job. A job goes whole into the next
 * stretch of free time that holds it with its travel. A job of more than half a day (or longer than any
 * stretch) starts in the next free time and runs on over breaks and into the next day, but doesn't
 * start in a gap before a fixed booking. Nothing is saved.
 */
export function plan(input: PlanInput): Plan {
  const { zone, travel, now } = input;
  const today = localDate(now, zone);
  const visits = [...input.visits].sort((a, b) => a.start - b.start);

  // Travel to each fixed booking, from the visit before it that day, otherwise from the start location: its drive
  // from Azure Maps when that is on and saved (BL21.19), otherwise the estimate.
  const visitTravel: Plan["visitTravel"] = [];
  if (travel.on) {
    for (let i = 0; i < visits.length; i++) {
      const v = visits[i];
      const day = localDate(v.start, zone);
      const before = [...visits.slice(0, i)].reverse().find((p) => localDate(p.end, zone) === day && p.end <= v.start);
      const t: Trip = travel.routes && v.drive ? { ...v.drive, allowance: false, route: true } : trip(before ? before.location : input.home, v.location, travel);
      if (t.minutes > 0) visitTravel.push({ start: Math.max(v.start - t.minutes * MINUTE, before ? before.end : -Infinity), end: v.start, trip: t });
    }
  }
  let free = subtractIntervals(clip(input.time.free, { start: now, end: Infinity }), visitTravel);
  free = mergeIntervals(free).filter((i) => i.end - i.start >= MINUTE);
  const longest = free.reduce((m, i) => Math.max(m, i.end - i.start), 0);
  // A stretch of free time that ends inside working time ends at a fixed booking or the drive to one.
  const endsAtBooking = (stretch: Interval) => input.time.available.some((a) => a.start <= stretch.end && a.end > stretch.end);

  // Where the technician is at a moment: after the last planned job or fixed booking that day, else at the start.
  const placed: { end: number; location: Point | null }[] = [];
  const whereAt = (t: number): Point | null | "none" => {
    const day = localDate(t, zone);
    let best: { end: number; location: Point | null } | null = null;
    for (const p of [...placed, ...visits]) {
      if (p.end <= t && localDate(p.end, zone) === day && (!best || p.end > best.end)) best = p;
    }
    return best ? best.location : input.home;
  };

  const remaining = [...input.jobs].sort((a, b) => urgency(a, b, today));
  const out: PlannedJob[] = [];
  const unplaced: string[] = [];
  let cursor = 0; // index into free
  let at = free[0]?.start ?? now;

  // A job can't start before its From Date: until then the time goes to the jobs that can.
  const opens = (j: PlanJob) => (j.fromDate ? localToInstant(j.fromDate, 0, zone) : -Infinity);
  while (remaining.length) {
    if (cursor >= free.length) { unplaced.push(...remaining.map((j) => j.id)); break; }
    const ready = remaining.filter((j) => opens(j) <= at);
    if (!ready.length) {
      // Nothing may start yet: go on to the first moment a job's window opens.
      const next = Math.min(...remaining.map(opens));
      while (cursor < free.length && free[cursor].end <= next) cursor++;
      if (cursor < free.length) at = Math.max(free[cursor].start, next);
      continue;
    }
    const head = ready[0];
    // Equally due and equally important: nearest first from where the technician will be.
    let pick = head;
    const here = whereAt(at);
    if (travel.on && here && here !== "none") {
      let best = Infinity;
      for (const j of ready) {
        if (!sameGroup(head, j, today) || !j.location) continue;
        const km = distanceKm(here, j.location);
        if (km < best) { best = km; pick = j; }
      }
    }
    const job = remaining.splice(remaining.indexOf(pick), 1)[0];
    const minutes = Math.max(1, Math.round(job.minutes));

    // The next stretch that holds the travel and the whole job. A job longer than any stretch, or a long job, may
    // instead start where there's room for the drive and an hour of work, and run on into the next working time;
    // a long job doesn't start in a gap before a fixed booking.
    let i = cursor;
    let start = at;
    let t: Trip = { minutes: 0, km: null, allowance: false };
    let fits = false;
    for (; i < free.length; i++) {
      start = Math.max(free[i].start, i === cursor ? at : free[i].start);
      t = trip(whereAt(start), job.location, travel);
      const room = free[i].end - start;
      const need = (t.minutes + minutes) * MINUTE;
      if (room >= need) { fits = true; break; }
      const canStart = room >= (t.minutes + Math.min(minutes, FREE_FROM_MINUTES)) * MINUTE;
      if (canStart && (need > longest || (minutes > LONG_JOB_MINUTES && !endsAtBooking(free[i])))) { fits = true; break; }
    }
    if (!fits || i >= free.length) { unplaced.push(job.id); continue; }

    // Lay the travel, then the work, from start on.
    const pieces: Piece[] = [];
    let left = (t.minutes + minutes) * MINUTE;
    let travelLeft = t.minutes * MINUTE;
    let workStart: number | null = null;
    let j = i;
    let pos = start;
    for (; j < free.length && left > 0; j++) {
      const s = j === i ? pos : free[j].start;
      const room = free[j].end - s;
      const used = Math.min(room, left);
      const travelPart = Math.min(used, travelLeft);
      travelLeft -= travelPart;
      const workFrom = s + travelPart;
      const workTo = s + used;
      if (workTo > workFrom) {
        if (workStart == null) workStart = workFrom;
        pieces.push({ start: workFrom, end: workTo, day: localDate(workFrom, zone) });
      }
      left -= used;
      pos = s + used;
      if (left <= 0) break;
    }
    if (left > 0 || workStart == null) { unplaced.push(job.id); continue; }
    const end = pieces[pieces.length - 1].end;
    // Free time used up to here; what's left of the stretch stays for the next job.
    cursor = j;
    at = end;
    if (at >= free[cursor].end) { cursor++; at = free[cursor]?.start ?? at; }
    placed.push({ end, location: job.location });
    const endDay = localDate(end - 1, zone);
    out.push({
      id: job.id, order: out.length + 1, start: workStart, end, pieces, travel: t, travelStart: start,
      late: job.toDate != null && dayNumber(endDay) > dayNumber(job.toDate),
      overdue: job.toDate != null && dayNumber(job.toDate) < dayNumber(today),
    });
  }

  // Free from: the first hour or more that the planned work and its travel leave free.
  const unused = subtractIntervals(free, out.map((j) => ({ start: j.travelStart, end: j.end })));
  const nextFree = unused.find((i) => i.end - i.start >= FREE_FROM_MINUTES * MINUTE)?.start ?? null;

  return { jobs: out, unplaced, nextFree, visitTravel, days: dayLoads(input, out, visitTravel) };
}

/** The workload of each day in the resource's time, for the board's Weeks bars (BL21.7). */
function dayLoads(input: PlanInput, jobs: PlannedJob[], visitTravel: Plan["visitTravel"]): Map<DateKey, DayLoad> {
  const { zone, time } = input;
  const days = new Map<DateKey, DayLoad>();
  const dayOf = (d: DateKey) => {
    let x = days.get(d);
    if (!x) { x = { day: d, available: 0, off: 0, past: 0, booked: 0, travel: 0, assigned: 0, late: 0, free: 0 }; days.set(d, x); }
    return x;
  };
  // Spread an interval's minutes over the local days it touches.
  const spread = (list: Interval[], add: (load: DayLoad, minutes: number) => void) => {
    for (const iv of list) {
      let s = iv.start;
      while (s < iv.end) {
        const d = localDate(s, zone);
        const next = localToInstant(addDays(d, 1), 0, zone);
        const e = Math.min(iv.end, next);
        add(dayOf(d), (e - s) / MINUTE);
        s = e;
      }
    }
  };
  spread(time.available, (l, m) => { l.available += m; });
  spread(subtractIntervals(time.working, time.available), (l, m) => { l.off += m; });
  spread(subtractIntervals(clip(time.free, { start: -Infinity, end: input.now }), visitTravel), (l, m) => { l.past += m; });
  const bookedInWork = subtractIntervals(time.available, time.free);
  spread(bookedInWork, (l, m) => { l.booked += m; });
  spread(visitTravel.flatMap((v) => clip(time.available, v)), (l, m) => { l.travel += m; });
  for (const j of jobs) {
    spread(j.pieces, (l, m) => { l.assigned += m; if (j.late) l.late += m; });
    // Only working time: the drive is never split from the work over a night, but stay safe.
    if (j.travel.minutes > 0) spread(clip(time.available, { start: j.travelStart, end: j.start }), (l, m) => { l.travel += m; });
  }
  for (const l of days.values()) l.free = Math.max(0, l.available - l.past - l.booked - l.travel - l.assigned);
  return days;
}

/** Totals of several days, such as a week. */
export function sumLoads(days: Map<DateKey, DayLoad>, keys: DateKey[]): DayLoad {
  const total: DayLoad = { day: keys[0] ?? "", available: 0, off: 0, past: 0, booked: 0, travel: 0, assigned: 0, late: 0, free: 0 };
  for (const k of keys) {
    const d = days.get(k);
    if (!d) continue;
    total.available += d.available; total.off += d.off; total.past += d.past; total.booked += d.booked; total.travel += d.travel;
    total.assigned += d.assigned; total.late += d.late; total.free += d.free;
  }
  return total;
}

// ---------- At risk (BL21.9) ----------

/** A job that isn't fully booked is at risk from this many days before its To Date. */
export const AT_RISK_DAYS = 2;

/**
 * BL21.9: a job that isn't fully booked is at risk when its To Date has passed or is at most two days away,
 * whoever has it: the office, a technician, or nobody (open for pickup). A job with no To Date never is.
 */
export function atRisk(toDate: DateKey | null, today: DateKey): boolean {
  return toDate != null && dayNumber(toDate) - dayNumber(today) <= AT_RISK_DAYS;
}

// ---------- Does the work fit (BL21.18) ----------

/** The jobs chip looks this far ahead for the free time before jobs are due. */
export const FIT_WEEKS = 8;

export interface JobsFit {
  /** The work left in the jobs due by `by`, overdue ones included, in minutes. */
  work: number;
  /** The free time from now to the end of `by`, after bookings and the travel to them, in minutes. */
  free: number;
  by: DateKey;
  fits: boolean;
}

/**
 * BL21.18: whether a technician's assigned jobs fit before they are due. For each To Date, the work of the jobs
 * due by then is held against their free time from now to the end of that day; an overdue job is due today.
 * The answer is the date that is shortest of time, or the last date when everything fits. Jobs with no To Date,
 * or due after `last`, don't count, nor does the travel to the jobs: the technician picks the order. Null when
 * no job counts.
 */
export function jobsFit(jobs: { toDate: DateKey | null; minutes: number }[], freeByDay: Map<DateKey, number>, today: DateKey, last: DateKey): JobsFit | null {
  const due = jobs.filter((j) => j.toDate != null && dayNumber(j.toDate) <= dayNumber(last))
    .map((j) => ({ day: dayNumber(j.toDate!) < dayNumber(today) ? today : j.toDate!, minutes: j.minutes }));
  if (!due.length) return null;
  const dates = [...new Set(due.map((j) => j.day))].sort((a, b) => dayNumber(a) - dayNumber(b));
  let free = 0, day = today;
  const fits: JobsFit[] = [];
  for (const by of dates) {
    for (; dayNumber(day) <= dayNumber(by); day = addDays(day, 1)) free += freeByDay.get(day) ?? 0;
    const work = due.filter((j) => dayNumber(j.day) <= dayNumber(by)).reduce((sum, j) => sum + j.minutes, 0);
    fits.push({ work, free, by, fits: work <= free });
  }
  const short = fits.filter((f) => !f.fits).sort((a, b) => (a.free - a.work) - (b.free - b.work))[0];
  return short ?? fits[fits.length - 1];
}

// ---------- Start and Book on the phone (BL21.6) ----------

/** The nearest quarter hour, for a booking started now. */
export const nearestQuarter = (instant: number) => Math.round(instant / (15 * MINUTE)) * 15 * MINUTE;

/** Hours as "5.5 h", for workload texts. */
export const hoursText = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`;

/** "New" for a day after the job was assigned (BL21.6). */
export const isNew = (assignedOn: number | null, now: number) => assignedOn != null && now - assignedOn < 24 * 3600000 && now >= assignedOn - 60000;
