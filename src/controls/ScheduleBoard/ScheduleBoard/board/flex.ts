// Flexible planning on the board (D52, BL21): each technician's assigned jobs with the work they have left
// (BL21.7), the travel in front of fixed visits (BL21.11), and in Assign, when each technician would be done
// with the job after their other jobs, to rank them (BL21.2). Assigned jobs aren't put on days: they aren't
// booked, and the technician picks the time (owner, 18 December 2026). Nothing here is saved.

import type { BoardData, CardView, ResourcePlaces } from "./data";
import { addDays, dayNumber, localToInstant, type DateKey, type Interval, type ResourceData, resourceTime } from "../../../shared/availability";
import {
  bookedMinutes, dropMinutes, isCanceled, isFullyBooked,
  type BoardBooking, type BoardRequirement, type BoardResource, type BookingStatus,
} from "../../../shared/board";
import { distanceKm, jobsFit, plan, pointOf, DEFAULT_TRAVEL, FIT_WEEKS, type JobsFit, type Plan, type PlanJob, type Point, type TravelSettings } from "../../../shared/planning";

/** A technician's assigned jobs that still have work left, with the minutes left, and the plan of their visits: travel and each day's load. */
export interface FlexRow {
  jobs: BoardRequirement[];
  minutes: Map<string, number>;
  plan: Plan | null;
  /** BL21.18: whether the jobs fit in the free time before they are due; null when none has a To Date. */
  fit: JobsFit | null;
}

export interface AssignFit {
  resource: BoardResource;
  /** When the job would be done if it were assigned now, after their other jobs; null when it doesn't fit in the next weeks. */
  finish: number | null;
  /** Done after the window's last day. */
  late: boolean;
  /** Straight-line km from their start location to the job, when both are known. */
  km: number | null;
  /** Their other assigned jobs, and the hours of work in them. */
  jobs: number;
  minutes: number;
  preferred: boolean;
}
export interface AssignFits { fits: Map<string, AssignFit>; restricted: Set<string> }

/** How far ahead Assign plans: four weeks, or to a week after the job's To Date. */
export const PLAN_WEEKS = 4;

export class Flex {
  travel: TravelSettings = { ...DEFAULT_TRAVEL };
  /** BL21.14: Assigned Jobs and Pickup in Field Service Settings. Off, the board works with bookings only. */
  assigned = false;
  private places = new Map<string, ResourcePlaces>();
  private workOrders = new Map<string, Point | null>();

  constructor(private data: BoardData, private statuses: () => Map<string, BookingStatus>) {}

  async start(): Promise<void> { const p = await this.data.planningSettings(); this.travel = p.travel; this.assigned = p.assignedJobs; }

  /** Start locations of resources, read once per session: they rarely change. */
  async ensurePlaces(ids: string[]): Promise<void> {
    const missing = [...new Set(ids)].filter((id) => !this.places.has(id));
    if (!missing.length) return;
    const got = await this.data.resourcePlaces(missing);
    for (const id of missing) this.places.set(id, got.get(id) ?? { start: null, end: null });
  }

  home(resourceId: string): Point | null | "none" { return this.places.get(resourceId)?.start ?? null; }

  private async ensureWorkOrders(ids: (string | null)[]): Promise<void> {
    const missing = [...new Set(ids.filter((id): id is string => !!id))].filter((id) => !this.workOrders.has(id));
    if (!missing.length) return;
    const got = await this.data.workOrderPlaces(missing);
    for (const id of missing) this.workOrders.set(id, got.get(id) ?? null);
  }

  /** Straight-line km from a resource's start location to a job, when both are known. */
  kmTo(resourceId: string, req: BoardRequirement): number | null {
    const home = this.home(resourceId);
    const to = pointOf(req.lat, req.lon);
    return home && home !== "none" && to ? distanceKm(home, to) : null;
  }

  /** The assigned jobs of some resources that still have work left, with the minutes left (BL04.9). */
  async jobsOf(resourceIds: string[]): Promise<Map<string, { jobs: BoardRequirement[]; minutes: Map<string, number> }>> {
    const out = new Map(resourceIds.map((id) => [id, { jobs: [] as BoardRequirement[], minutes: new Map<string, number>() }]));
    if (!resourceIds.length) return out;
    const all = await this.data.assignedJobs(resourceIds);
    const bookings = all.length ? await this.data.requirementBookings(all.map((r) => r.id)) : [];
    for (const r of all) {
      const booked = bookedMinutes(r.id, bookings, this.statuses());
      // A job whose work is all booked has left the technician's list: it is in their visits now.
      if (isFullyBooked(r.duration, booked)) continue;
      const slot = out.get(r.assignedToId ?? "");
      if (!slot) continue;
      slot.jobs.push(r);
      slot.minutes.set(r.id, dropMinutes(r.duration, booked));
    }
    return out;
  }

  /** One technician's plan over a range: their jobs in the free time after their live bookings, with travel. */
  planOne(resource: BoardResource, data: ResourceData | null, live: BoardBooking[], jobs: BoardRequirement[], minutes: Map<string, number>, range: Interval, zone: string): Plan | null {
    if (!data || resource.timeZoneCode == null) return null;
    let time;
    try { time = resourceTime({ ...data, timeZoneCode: resource.timeZoneCode, bookings: live }, range); } catch { return null; }
    const visits = live.map((b) => ({ start: b.start, end: b.end, location: b.workOrderId ? this.workOrders.get(b.workOrderId) ?? null : null, drive: b.drive }));
    const planJobs: PlanJob[] = jobs.map((j) => ({
      id: j.id, minutes: minutes.get(j.id) ?? 60, fromDate: j.fromDate, toDate: j.toDate, priority: j.priorityValue ?? null, createdOn: j.createdOn, location: pointOf(j.lat, j.lon),
    }));
    return plan({ jobs: planJobs, time, visits, home: this.home(resource.id), zone, now: Date.now(), travel: this.travel });
  }

  /**
   * Loaded rows: each one's plan without jobs, for the travel in front of its visits and its day loads, and with
   * assigned jobs on, its jobs for the chip under the name. Each row gets its FlexRow.
   */
  async planRows(rows: { resource: BoardResource; data: ResourceData | null; live: BoardBooking[]; set: (f: FlexRow) => void }[], range: Interval, zone: string, withJobs: boolean, card: CardView, today: DateKey): Promise<void> {
    if (!rows.length) return;
    const ids = rows.map((r) => r.resource.id);
    const [jobs] = await Promise.all([
      withJobs ? this.jobsOf(ids) : Promise.resolve(new Map<string, { jobs: BoardRequirement[]; minutes: Map<string, number> }>()),
      this.travel.on ? this.ensurePlaces(ids) : Promise.resolve(),
      this.travel.on ? this.ensureWorkOrders(rows.flatMap((r) => r.live.map((b) => b.workOrderId))) : Promise.resolve(),
    ]);
    const fits = withJobs ? await this.fitsOf(rows.map((r) => r.resource), jobs, card, zone, today) : new Map<string, JobsFit>();
    for (const r of rows) {
      const j = jobs.get(r.resource.id) ?? { jobs: [], minutes: new Map<string, number>() };
      r.set({ jobs: j.jobs, minutes: j.minutes, plan: this.planOne(r.resource, r.data, r.live, [], new Map(), range, zone), fit: fits.get(r.resource.id) ?? null });
    }
  }

  /**
   * BL21.18: whether each person's jobs fit before they are due. Their free time is planned from today to their
   * last To Date (at most eight weeks out), after their bookings and the travel to them.
   */
  private async fitsOf(resources: BoardResource[], jobs: Map<string, { jobs: BoardRequirement[]; minutes: Map<string, number> }>, card: CardView, zone: string, today: DateKey): Promise<Map<string, JobsFit>> {
    const out = new Map<string, JobsFit>();
    const last = addDays(today, FIT_WEEKS * 7);
    const dueOf = (id: string) => (jobs.get(id)?.jobs ?? []).map((j) => j.toDate).filter((d): d is DateKey => !!d && dayNumber(d) <= dayNumber(last));
    const who = resources.filter((r) => r.timeZoneCode != null && dueOf(r.id).length);
    if (!who.length) return out;
    const end = who.flatMap((r) => dueOf(r.id)).reduce((a, d) => (dayNumber(d) > dayNumber(a) ? d : a), today);
    const range = { start: localToInstant(today, 0, zone), end: localToInstant(addDays(end, 1), 0, zone) };
    const ids = who.map((r) => r.id);
    const [bookings, availability] = await Promise.all([
      this.data.bookings(card, ids, range),
      this.data.availability(who.map((r) => ({ id: r.id, timeZoneCode: r.timeZoneCode })), range),
    ]);
    const live = bookings.filter((b) => !isCanceled(b.statusId ? this.statuses().get(b.statusId) : null));
    if (this.travel.on) await this.ensureWorkOrders(live.map((b) => b.workOrderId));
    for (const r of who) {
      const p = this.planOne(r, availability.get(r.id) ?? null, live.filter((b) => b.resourceId === r.id), [], new Map(), range, zone);
      const j = jobs.get(r.id);
      if (!p || !j) continue;
      const fit = jobsFit(j.jobs.map((x) => ({ toDate: x.toDate, minutes: j.minutes.get(x.id) ?? 0 })), new Map([...p.days].map(([d, l]) => [d, l.free])), today, last);
      if (fit) out.set(r.id, fit);
    }
    return out;
  }

  /**
   * BL21.2: Assign works like Find availability. Each candidate (the resources the chips leave, never a crew) is
   * planned with the job added to their other jobs, the job's window as its From and To Date, in the free time
   * after their bookings. Those Restricted for the job's customer or work order (BL21.5) are left out.
   */
  async assignFits(req: BoardRequirement, minutes: number, window: { from: DateKey; to: DateKey }, candidates: BoardResource[], card: CardView, zone: string, today: DateKey, preferred: Set<string>): Promise<AssignFits> {
    const restrictedRows = await this.data.restricted(req.workOrderId ? [req.workOrderId] : [], req.accountId ? [req.accountId] : []);
    const restricted = new Set(restrictedRows.map((r) => r.resourceId));
    const eligible = candidates.filter((r) => !restricted.has(r.id));
    const fits = new Map<string, AssignFit>();
    if (!eligible.length) return { fits, restricted };
    const range = this.planRange(today, window.to, zone);
    const [bookings, availability, jobs] = await Promise.all([
      this.data.bookings(card, eligible.map((r) => r.id), range),
      this.data.availability(eligible.map((r) => ({ id: r.id, timeZoneCode: r.timeZoneCode })), range),
      this.jobsOf(eligible.map((r) => r.id)),
      this.ensurePlaces(eligible.map((r) => r.id)),
    ]);
    const live = bookings.filter((b) => !isCanceled(b.statusId ? this.statuses().get(b.statusId) : null));
    if (this.travel.on) await this.ensureWorkOrders(live.map((b) => b.workOrderId));
    const job: BoardRequirement = { ...req, fromDate: window.from, toDate: window.to };
    for (const r of eligible) {
      const own = jobs.get(r.id) ?? { jobs: [], minutes: new Map<string, number>() };
      const others = own.jobs.filter((j) => j.id !== req.id);
      const withJob = new Map(own.minutes).set(req.id, minutes);
      const p = this.planOne(r, availability.get(r.id) ?? null, live.filter((b) => b.resourceId === r.id), [...others, job], withJob, range, zone);
      const placed = p?.jobs.find((j) => j.id === req.id);
      fits.set(r.id, {
        resource: r, finish: placed?.end ?? null, late: placed ? placed.late : true, km: this.kmTo(r.id, req),
        jobs: others.length, minutes: others.reduce((sum, j) => sum + (own.minutes.get(j.id) ?? 0), 0), preferred: preferred.has(r.id),
      });
    }
    return { fits, restricted };
  }

  /** Soonest done first: on time before late, then preferred, then the nearest. Those with no room come last. */
  static rank(a: AssignFit, b: AssignFit): number {
    return Number(a.finish == null) - Number(b.finish == null) || Number(a.late) - Number(b.late)
      || Number(b.preferred) - Number(a.preferred) || (a.finish ?? 0) - (b.finish ?? 0) || (a.km ?? Infinity) - (b.km ?? Infinity) || a.resource.name.localeCompare(b.resource.name);
  }

  /** Today to four weeks on, or to a week after a To Date further out. */
  planRange(today: DateKey, toDate: DateKey | null, zone: string): Interval {
    let end = addDays(today, PLAN_WEEKS * 7);
    if (toDate && dayNumber(toDate) + 7 > dayNumber(end)) end = addDays(toDate, 7);
    return { start: localToInstant(today, 0, zone), end: localToInstant(end, 0, zone) };
  }
}
