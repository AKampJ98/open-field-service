// Open Field Service · schedule board logic (BL15). Pure functions on plain data, so the board's
// rules can be tested without Dataverse or a browser. The board's code passes plain data between
// small parts (schedule-board.md, "How companies change the board").

import { addDays, dayNumber, freeSlots, localDate, localToInstant, mergeIntervals, offsetMinutes, subtractIntervals, type DateKey, type Interval, type ResourceTime } from "./availability";
import { addToEntity, andIntoRootFilter, condition, el, entityOf, filter, layoutColumns, linkEntities, parseXml, serializeXml, withAttributes, withoutFiltersAndOrders, type XmlNode } from "./fetchxml";
import { SAVED_DRIVE_COLUMNS, type SavedDrive } from "./planning";

export const PREFIX = 583120000;
/** Booking status Status = Canceled (ofs_bookingstatus.ofs_status). */
export const STATUS_CANCELED = PREFIX + 2;
/** Booking status Field Service Status = Canceled (the same values as Choices.FieldServiceStatus in the plugins). */
export const FIELD_SERVICE_STATUS_CANCELED = PREFIX + 3;
export const MINUTE = 60000;
export const HOUR = 3600000;
export const SNAP_MINUTES = 15;

// ---------- Plain data ----------

export interface BookingStatus { id: string; name: string; color: string | null; status: number | null; fieldServiceStatus: number | null }
export interface CardField { label: string; value: string }
export interface BoardBooking {
  id: string;
  name: string;
  resourceId: string;
  requirementId: string | null;
  workOrderId: string | null;
  workOrderName: string;
  start: number;
  end: number;
  /** Duration column in minutes (BL04.9 sums this). */
  duration: number;
  statusId: string | null;
  priorityColor: string | null;
  /** The crew this booking was made for, when a crew was booked (BL20.3). */
  crewId: string | null;
  /** The Schedule board card view's columns, in order (BL15.3). */
  fields: CardField[];
  /** Planned By (D52, BL21.8): Office, Technician or Agreement; null on bookings from before it. */
  plannedBy?: number | null;
  /** The drive to it from Azure Maps, when saved (BL21.19). */
  drive?: SavedDrive | null;
}
export interface BoardRequirement {
  id: string;
  name: string;
  workOrderId: string | null;
  workOrderName: string;
  account: string;
  city: string;
  incidentType: string;
  /** Duration in minutes. */
  duration: number;
  fromDate: DateKey | null;
  toDate: DateKey | null;
  priorityName: string;
  priorityColor: string | null;
  /** Created On, for sorting in the Book dialog. */
  createdOn: number | null;
  /** The work order's service account, for its preferred resources (BL19.2). */
  accountId: string | null;
  /** The requirement's Territory, for Find availability's territory chip (BL18.7). */
  territoryId: string | null;
  territoryName: string;
  /** Flexible planning (D52, BL21): the technician who has the job, and whether it is open for pickup. */
  assignedToId?: string | null;
  assignedToName?: string;
  openForPickup?: boolean;
  /** The priority's Priority Value, for the suggested order (higher first). */
  priorityValue?: number | null;
  /** The work order's latitude and longitude (BL21.11). */
  lat?: number | null;
  lon?: number | null;
}
export interface BoardResource { id: string; name: string; type: number | null; typeName: string; timeZoneCode: number | null; categories: string[]; categoryIds: string[] }

/** BL05.6, BL13.7: a status counts as Canceled when its Status or its Field Service Status is Canceled. */
export const isCanceled = (s: BookingStatus | undefined | null) => !!s && (s.status === STATUS_CANCELED || s.fieldServiceStatus === FIELD_SERVICE_STATUS_CANCELED);

// ---------- Time ----------

/** Snaps a moment to 15 minutes (BL15.5). Every time zone's offset is a whole number of 15 minutes, so this is the same in any zone. */
export const snap = (instant: number) => Math.round(instant / (SNAP_MINUTES * MINUTE)) * SNAP_MINUTES * MINUTE;

/** "HH:mm" on the clock of a zone. */
export function clock(instant: number, zone: string): string {
  const wall = instant + offsetMinutes(instant, zone) * MINUTE;
  const m = Math.round(((wall % 86400000) + 86400000) % 86400000 / MINUTE);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * "YYYY-MM-DDTHH:mm:ss" on the clock of a zone, without a time zone mark. Forms opened with values
 * read date and time values as the user's own clock (their Dataverse time zone), so the board passes
 * times that way (BL15.9).
 */
export function wallClock(instant: number, zone: string): string {
  return new Date(instant + offsetMinutes(instant, zone) * MINUTE).toISOString().slice(0, 19);
}

/** The days shown, starting at a date. */
export const daysFrom = (first: DateKey, count: number): DateKey[] => Array.from({ length: count }, (_, i) => addDays(first, i));

/** The moments the shown days start and end, in the board's time zone (BL15.14). */
export function rangeOf(days: DateKey[], zone: string): Interval {
  return { start: localToInstant(days[0], 0, zone), end: localToInstant(addDays(days[days.length - 1], 1), 0, zone) };
}

/** The start of each day (strong lines between days), and of the day after the last. */
export const dayStarts = (days: DateKey[], zone: string) => [...days, addDays(days[days.length - 1], 1)].map((d) => localToInstant(d, 0, zone));

export interface Tick { at: number; label: string; major: boolean }
const STEPS = [15, 30, 60, 120, 180, 360, 720, 1440];
/** The smallest tick step, in minutes, that leaves at least `minPx` between labels. */
export const tickStep = (pxPerHour: number, minPx = 44) => STEPS.find((s) => (s / 60) * pxPerHour >= minPx) ?? 1440;

/** Hour ticks on the board's clock. A clock change leaves out the missing hour or repeats none. */
export function hourTicks(days: DateKey[], zone: string, stepMinutes: number): Tick[] {
  const ticks: Tick[] = [];
  const seen = new Set<number>();
  for (const d of days) {
    for (let m = 0; m < 1440; m += stepMinutes) {
      const at = localToInstant(d, m, zone);
      if (seen.has(at) || localDate(at, zone) !== d) continue; // a missing hour moves forward onto an existing tick
      seen.add(at);
      ticks.push({ at, label: clock(at, zone), major: m === 0 });
    }
  }
  return ticks;
}

// ---------- Geometry of the Hours scale ----------

/** A stretch of shown time; `before` is the shown time ahead of it, in milliseconds. */
export interface HourSegment { start: number; end: number; before: number }
/** Without segments the time runs on without gaps; with them, hidden time takes no width (Hide non-working hours). */
export interface HourGeometry { start: number; pxPerHour: number; segments?: HourSegment[] }

/** The last segment that starts at or before the moment, or null before the first. */
function segmentAt(segments: HourSegment[], instant: number): HourSegment | null {
  let lo = 0, hi = segments.length - 1, hit: HourSegment | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].start <= instant) { hit = segments[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return hit;
}

/** The x of a moment. A moment in hidden time sits at the gap, where the next shown stretch begins. */
export function xOf(g: HourGeometry, instant: number): number {
  if (!g.segments?.length) return ((instant - g.start) / HOUR) * g.pxPerHour;
  const seg = segmentAt(g.segments, instant);
  if (!seg) return 0;
  return ((seg.before + Math.min(instant, seg.end) - seg.start) / HOUR) * g.pxPerHour;
}

/** The moment at an x. At a gap, it is the start of the shown stretch after it. */
export function instantAt(g: HourGeometry, x: number): number {
  if (!g.segments?.length) return g.start + (x / g.pxPerHour) * HOUR;
  const shown = (x / g.pxPerHour) * HOUR;
  let seg = g.segments[0];
  for (const s of g.segments) { if (s.before <= shown) seg = s; else break; }
  return Math.min(seg.end, seg.start + shown - seg.before);
}

/**
 * Hide non-working hours: the stretches of the range, at least `minMinutes` long, when nobody in
 * `busy` (working time and bookings of the shown resources) is working. With no busy time at all
 * nothing is hidden, so the board never goes blank.
 */
export function hiddenGaps(range: Interval, busy: Interval[], minMinutes = 240): Interval[] {
  const inRange = busy.map((b) => ({ start: Math.max(b.start, range.start), end: Math.min(b.end, range.end) })).filter((b) => b.end > b.start);
  if (!inRange.length) return [];
  return subtractIntervals([range], mergeIntervals(inRange)).filter((g) => g.end - g.start >= minMinutes * MINUTE);
}

/** The shown stretches of a range once the hidden gaps are taken out. */
export function visibleSegments(range: Interval, hidden: Interval[]): HourSegment[] {
  const out: HourSegment[] = [];
  let before = 0;
  for (const s of subtractIntervals([range], hidden)) {
    out.push({ start: s.start, end: s.end, before });
    before += s.end - s.start;
  }
  return out;
}

/** True when the moment is in hidden time; a gap's end is already shown. */
export const isHidden = (hidden: Interval[], instant: number) => hidden.some((h) => instant >= h.start && instant < h.end);

/**
 * Find availability's duration box (BL15.11): "2:30", "2 h 30 min", "2h30", "2.5" or "2,5" (hours), "90 min" or "90m".
 * A plain whole number is hours. Null when it can't be read or isn't between 15 minutes and 24 hours.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase().replace(",", ".");
  let minutes: number | null = null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{1,2}):([0-5]\d)$/.exec(t))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(\d+(?:\.\d+)?)\s*(?:h|t|hours?|timer?)?$/.exec(t))) minutes = Math.round(Number(m[1]) * 60);
  else if ((m = /^(\d+)\s*(?:m|min|mins|minutes?|minutter?)$/.exec(t))) minutes = Number(m[1]);
  else if ((m = /^(\d+)\s*(?:h|t)\s*(\d+)\s*(?:m|min|minutes?)?$/.exec(t))) minutes = Number(m[1]) * 60 + Number(m[2]);
  if (minutes == null || !Number.isFinite(minutes)) return null;
  return minutes >= 15 && minutes <= 1440 ? minutes : null;
}

/** "2 h 30 min", "45 min", "3 h". */
export const formatDuration = (minutes: number) => (minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`).replace(/^0 h /, "");

// ---------- Rows ----------

/** Puts bookings of one row into lanes so overlapping ones sit under each other. */
export function lanes<T extends { id: string; start: number; end: number }>(items: T[]): { lane: Map<string, number>; count: number } {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const ends: number[] = [];
  const lane = new Map<string, number>();
  for (const b of sorted) {
    let i = ends.findIndex((e) => e <= b.start);
    if (i < 0) { i = ends.length; ends.push(b.end); } else ends[i] = b.end;
    lane.set(b.id, i);
  }
  return { lane, count: Math.max(1, ends.length) };
}

/** BL05.3, BL13.7: the parts of each booking that overlap another live booking of the same resource. */
export function overlaps(bookings: { id: string; start: number; end: number }[]): Map<string, Interval[]> {
  const out = new Map<string, Interval[]>();
  for (const a of bookings) {
    const parts = bookings.filter((b) => b.id !== a.id && b.start < a.end && b.end > a.start)
      .map((b) => ({ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) }));
    if (parts.length) out.set(a.id, mergeIntervals(parts));
  }
  return out;
}

/** BL05.3, BL13.9: the part of a booking outside the resource's available time (working hours less closures and time off). */
export const outsideHours = (booking: Interval, available: Interval[]) => subtractIntervals([booking], available);

/** Booked minutes of a booking inside a range. */
export const minutesIn = (i: Interval, range: Interval) => Math.max(0, Math.min(i.end, range.end) - Math.max(i.start, range.start)) / MINUTE;

// ---------- Requirements (BL04.9, BL15.4, BL15.5) ----------

/** Booked minutes = the sum of the Duration of the requirement's non-canceled bookings. */
export function bookedMinutes(requirementId: string, bookings: { requirementId: string | null; duration: number; statusId: string | null }[], statuses: Map<string, BookingStatus>): number {
  return bookings.filter((b) => b.requirementId === requirementId && !isCanceled(b.statusId ? statuses.get(b.statusId) : null))
    .reduce((s, b) => s + (b.duration || 0), 0);
}
export const remainingMinutes = (duration: number, booked: number) => Math.max(0, duration - booked);
/**
 * BL15.4: nothing left to book. A requirement can have no Duration (no incidents or services and no
 * Default Booking Duration, which Field Service doesn't seed); it then counts as booked once it has a booking.
 */
export const isFullyBooked = (duration: number, booked: number) => (duration > 0 ? remainingMinutes(duration, booked) === 0 : booked > 0);
/** Minutes a drop books when the requirement has no Duration at all. */
export const NO_DURATION_MINUTES = 60;
/** A drop books the remaining duration, or the full Duration when nothing remains (a second technician). */
export const dropMinutes = (duration: number, booked: number) => remainingMinutes(duration, booked) || duration || NO_DURATION_MINUTES;

// ---------- Find availability (BL15.11) ----------

/** The requirement's From–To dates, or the next 14 days when it has none. */
export function searchDates(req: { fromDate: DateKey | null; toDate: DateKey | null }, today: DateKey): { from: DateKey; to: DateKey } {
  const from = req.fromDate ?? today;
  const to = req.toDate ?? (req.fromDate ? addDays(req.fromDate, 13) : addDays(today, 13));
  return dayNumber(to) < dayNumber(from) ? { from, to: from } : { from, to };
}

/** Free slots of at least `minutes`: the resource passes the free-time chip when there is one. */
export const fittingSlots = (time: ResourceTime, minutes: number) => freeSlots(time, minutes);

/** Resources that have every one of the required characteristics. */
export function withAllCharacteristics(required: string[], byResource: Map<string, Set<string>>): Set<string> {
  const out = new Set<string>();
  for (const [resource, have] of byResource) if (required.every((c) => have.has(c))) out.add(resource);
  return out;
}

// ---------- Queries from views (BL15.2, BL15.3, BL15.4, BL15.12) ----------

export interface QuickFilters { categories: string[]; characteristics: string[]; resourceType: number | null; name: string; territories: string[] }
export const noQuickFilters = (): QuickFilters => ({ categories: [], characteristics: [], resourceType: null, name: "", territories: [] });
/** The Territory filter's "No territory" choice: resources, or requirements, without one (BL18.5, BL18.6). */
export const NO_TERRITORY = "none";

/** Escapes text for a FetchXML like condition, so % and _ typed by the user match themselves. */
export const likeText = (text: string) => `%${text.replace(/[[\]%_]/g, (c) => `[${c}]`)}%`;

/** BL15.12: the quick filters as FetchXML parts for the bookable resource query. */
export function quickFilterNodes(q: QuickFilters): XmlNode[] {
  const nodes: XmlNode[] = [];
  const conditions: XmlNode[] = [];
  if (q.resourceType !== null) conditions.push(condition("ofs_resourcetype", "eq", q.resourceType));
  if (q.name.trim()) conditions.push(condition("ofs_name", "like", likeText(q.name.trim())));
  if (conditions.length) nodes.push(filter(conditions));
  if (q.categories.length) {
    nodes.push(el("link-entity", { name: "ofs_bookableresourcecategoryassn", from: "ofs_resource", to: "ofs_bookableresourceid", "link-type": "any" },
      [filter([condition("ofs_resourcecategory", "in", q.categories), condition("statecode", "eq", 0)])]));
  }
  for (const c of q.characteristics) {
    nodes.push(el("link-entity", { name: "ofs_bookableresourcecharacteristic", from: "ofs_resource", to: "ofs_bookableresourceid", "link-type": "any" },
      [filter([condition("ofs_characteristic", "eq", c), condition("statecode", "eq", 0)])]));
  }
  // BL18.5: resources with an active resource territory in any chosen territory, or with none.
  const ids = q.territories.filter((t) => t !== NO_TERRITORY);
  const none = q.territories.includes(NO_TERRITORY);
  const territoryLink = (type: string, conditions: XmlNode[]) => el("link-entity", { name: "ofs_resourceterritory", from: "ofs_resource", to: "ofs_bookableresourceid", "link-type": type }, [filter(conditions)]);
  const inTerritory = ids.length ? territoryLink("any", [condition("ofs_territory", "in", ids), condition("statecode", "eq", 0)]) : null;
  const withoutTerritory = none ? territoryLink("not any", [condition("statecode", "eq", 0)]) : null;
  if (inTerritory && withoutTerritory) nodes.push(filter([inTerritory, withoutTerritory], "or"));
  else if (inTerritory ?? withoutTerritory) nodes.push((inTerritory ?? withoutTerritory)!);
  return nodes;
}

export const RESOURCE_COLUMNS = ["ofs_bookableresourceid", "ofs_name", "ofs_resourcetype", "ofs_timezone"];
/** The resource view's query with the quick filters added, selecting what the board needs. */
export function resourceFetch(viewFetchXml: string, q: QuickFilters): string {
  return serializeXml(withAttributes(addToEntity(parseXml(viewFetchXml), ...quickFilterNodes(q)), RESOURCE_COLUMNS));
}

/** BL15.13: the query saved by Save as view: the view's query plus the quick filters, in one root filter. */
export function savedViewFetch(viewFetchXml: string, q: QuickFilters): string {
  const nodes = quickFilterNodes(q);
  // An "or" filter (territories with and without) stays whole; an "and" filter's conditions join the root filter.
  const conditions = nodes.filter((n) => n.name === "filter").flatMap((f) => (f.attrs.type === "or" ? [f] : f.children));
  const links = nodes.filter((n) => n.name === "link-entity");
  return serializeXml(addToEntity(andIntoRootFilter(parseXml(viewFetchXml), conditions), ...links));
}

const iso = (t: number) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
export const BOOKING_COLUMNS = ["ofs_bookableresourcebookingid", "ofs_name", "ofs_starttime", "ofs_endtime", "ofs_duration", "ofs_resource", "ofs_bookingstatus", "ofs_resourcerequirement", "ofs_workorder", "ofs_crew", "ofs_plannedby", ...SAVED_DRIVE_COLUMNS];
/** Alias of the link from a booking to its requirement's priority, for the priority stripe. */
export const PRIORITY_ALIAS = "ofs_boardpriority";

/**
 * BL15.3: bookings of some resources in a range, with the card view's columns (its filter and sort aren't used).
 * With `by` = "ofs_crew", the bookings made for some crews instead (BL20.4).
 */
export function bookingFetch(cardFetchXml: string, resourceIds: string[], range: Interval, by: "ofs_resource" | "ofs_crew" = "ofs_resource"): string {
  const card = withoutFiltersAndOrders(parseXml(cardFetchXml));
  const priority = el("link-entity", { name: "ofs_resourcerequirement", from: "ofs_resourcerequirementid", to: "ofs_resourcerequirement", "link-type": "outer", alias: "ofs_boardrequirement" }, [
    el("link-entity", { name: "ofs_priority", from: "ofs_priorityid", to: "ofs_priority", "link-type": "outer", alias: PRIORITY_ALIAS }, [el("attribute", { name: "ofs_prioritycolor" })]),
  ]);
  const where = filter([
    condition("statecode", "eq", 0),
    condition(by, "in", resourceIds),
    condition("ofs_starttime", "lt", iso(range.end)),
    condition("ofs_endtime", "gt", iso(range.start)),
  ]);
  return serializeXml(withAttributes(addToEntity(card, where, priority), BOOKING_COLUMNS));
}

/** The card's columns from the view's layout: the root table's and the linked tables' (alias.column). */
export function cardColumns(layoutXml: string, fetchXml: string): { name: string; alias: string | null; column: string; table: string }[] {
  const entity = entityOf(parseXml(fetchXml));
  const aliases = new Map(linkEntities(entity).map((l) => [l.attrs.alias, l.attrs.name]));
  return layoutColumns(layoutXml).map((name) => {
    const dot = name.indexOf(".");
    if (dot < 0) return { name, alias: null, column: name, table: entity.attrs.name };
    const alias = name.slice(0, dot);
    return { name, alias, column: name.slice(dot + 1), table: aliases.get(alias) ?? "" };
  });
}

/** A formatted value from a Web API row for a card column, as the user sees it in a view. */
export function cardValue(row: Record<string, unknown>, column: { name: string; alias: string | null; column: string }): string {
  const fmt = "@OData.Community.Display.V1.FormattedValue";
  const keys = column.alias ? [column.name] : [`_${column.column}_value`, column.column];
  for (const k of keys) {
    if (row[k + fmt] != null) return String(row[k + fmt]);
    if (row[k] != null && typeof row[k] !== "object") return String(row[k]);
  }
  return "";
}

/**
 * BL15.4: requirement view's query plus what the requirement pane shows, and an optional search.
 * BL18.6: with territories, only requirements in one of them (NO_TERRITORY: those without one).
 */
export function requirementFetch(viewFetchXml: string, search: string, territories: string[] = []): string {
  let fetch = parseXml(viewFetchXml);
  const wo = el("link-entity", { name: "ofs_workorder", from: "ofs_workorderid", to: "ofs_workorder", "link-type": "outer", alias: "ofs_boardwo" },
    [el("attribute", { name: "ofs_name" }), el("attribute", { name: "ofs_serviceaccount" }), el("attribute", { name: "ofs_city" }), el("attribute", { name: "ofs_primaryincidenttype" }),
      el("attribute", { name: "ofs_latitude" }), el("attribute", { name: "ofs_longitude" })]);
  const pr = el("link-entity", { name: "ofs_priority", from: "ofs_priorityid", to: "ofs_priority", "link-type": "outer", alias: "ofs_boardpr" },
    [el("attribute", { name: "ofs_prioritycolor" }), el("attribute", { name: "ofs_priorityvalue" })]);
  const extra: XmlNode[] = [wo, pr];
  if (search.trim()) {
    extra.push(filter([condition("ofs_name", "like", likeText(search.trim())),
      el("condition", { entityname: "ofs_boardwo", attribute: "ofs_name", operator: "like", value: likeText(search.trim()) })], "or"));
  }
  if (territories.length) {
    const ids = territories.filter((t) => t !== NO_TERRITORY);
    const parts = [...(ids.length ? [condition("ofs_territory", "in", ids)] : []), ...(territories.includes(NO_TERRITORY) ? [condition("ofs_territory", "null")] : [])];
    extra.push(filter(parts, "or"));
  }
  fetch = addToEntity(fetch, ...extra);
  return serializeXml(withAttributes(fetch, ["ofs_resourcerequirementid", "ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate", "createdon", "ofs_territory",
    "ofs_assignedto", "ofs_openforpickup"]));
}

// ---------- Preferred resources (BL19.3) ----------

export type Preference = "job" | "customer" | "both";
/** BL19.3: preferred resources first, in the view's order among themselves, then the rest in the view's order. */
export function preferredFirst<T extends { id: string }>(list: T[], preferred: Map<string, Preference>): T[] {
  if (!preferred.size) return list;
  return [...list.filter((r) => preferred.has(r.id)), ...list.filter((r) => !preferred.has(r.id))];
}
/** The heart's tooltip. */
export const preferenceText = (p: Preference) => (p === "both" ? "Preferred for this customer and this job" : p === "job" ? "Preferred for this job" : "Preferred for this customer");

// ---------- Board settings kept in the browser (BL15.1) ----------

export interface BoardSettings {
  resourceViewId: string | null;
  requirementViewId: string | null;
  /** Weeks (D52, BL21.7): each resource's workload per week, with its assigned jobs. */
  scale: "hours" | "days" | "weeks";
  pxPerHour: number;
  days: number;
  weeks: number;
  timeZoneCode: number | null;
  showCanceled: boolean;
  showFullyBooked: boolean;
  /** The quick filter row (category, characteristic, type) is open. */
  filtersOpen: boolean;
  /** The requirement pane's share of the board's height, and whether it is open. */
  paneShare: number;
  paneOpen: boolean;
  /** Hide non-working hours: time when none of the shown resources works is left out. */
  hideNonWorking: boolean;
  /** The Book dialog's list (BL15.16): its order, and whether it shows only requirements with time left to book. */
  bookSort: BookSort;
  bookOnlyOpen: boolean;
  /** BL18.6: the requirement list follows the Territory filter too. */
  filterRequirementsByTerritory: boolean;
  /** BL21.11: the Travel toggle, shown only when Calculate Travel is on. */
  showTravel: boolean;
}
export type BookSort = "newest" | "oldest" | "view";
const BOOK_SORTS: BookSort[] = ["newest", "oldest", "view"];

/** BL15.16: newest or oldest Created On first, or the requirement view's own order. Rows without a date go last. */
export function sortRequirements<T extends { createdOn: number | null }>(list: T[], sort: BookSort): T[] {
  if (sort === "view") return [...list];
  const sign = sort === "newest" ? -1 : 1;
  return [...list].sort((a, b) => (a.createdOn == null ? 1 : b.createdOn == null ? -1 : sign * (a.createdOn - b.createdOn)));
}
export const PANE_SHARE = { min: 0.15, max: 0.7, default: 0.3 };
export const defaultSettings = (): BoardSettings => ({
  resourceViewId: null, requirementViewId: null, scale: "hours", pxPerHour: 60, days: 1, weeks: 2, timeZoneCode: null,
  showCanceled: false, showFullyBooked: false, filtersOpen: false, paneShare: PANE_SHARE.default, paneOpen: true, hideNonWorking: false,
  bookSort: "newest", bookOnlyOpen: false, filterRequirementsByTerritory: false, showTravel: true,
});
const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
/** Reads remembered settings, ignoring anything missing or out of range. */
export function readSettings(json: string | null): BoardSettings {
  const d = defaultSettings();
  if (!json) return d;
  try {
    const s = JSON.parse(json) as Partial<BoardSettings>;
    return {
      resourceViewId: typeof s.resourceViewId === "string" ? s.resourceViewId : null,
      requirementViewId: typeof s.requirementViewId === "string" ? s.requirementViewId : null,
      scale: s.scale === "days" || s.scale === "weeks" ? s.scale : "hours",
      pxPerHour: clampInt(s.pxPerHour, 4, 240, d.pxPerHour),
      days: clampInt(s.days, 1, 14, d.days),
      weeks: clampInt(s.weeks, 1, 12, d.weeks),
      timeZoneCode: typeof s.timeZoneCode === "number" ? s.timeZoneCode : null,
      showCanceled: s.showCanceled === true,
      showFullyBooked: s.showFullyBooked === true,
      filtersOpen: s.filtersOpen === true,
      paneShare: typeof s.paneShare === "number" && Number.isFinite(s.paneShare) ? Math.min(PANE_SHARE.max, Math.max(PANE_SHARE.min, s.paneShare)) : d.paneShare,
      paneOpen: s.paneOpen !== false,
      hideNonWorking: s.hideNonWorking === true,
      bookSort: BOOK_SORTS.includes(s.bookSort as BookSort) ? (s.bookSort as BookSort) : d.bookSort,
      bookOnlyOpen: s.bookOnlyOpen === true,
      filterRequirementsByTerritory: s.filterRequirementsByTerritory === true,
      showTravel: s.showTravel !== false,
    };
  } catch { return d; }
}

// ---------- Undo (BL15.10) ----------

export interface BookingPlace { id: string; start: number; end: number; resourceId: string }
/** The last moves, reassignments and resizes made on this board, newest last. Each entry is one action, which can cover several bookings. */
export class UndoStack {
  private entries: BookingPlace[][] = [];
  push(before: BookingPlace[]): void { if (before.length) this.entries.push(before.map((b) => ({ ...b }))); }
  pop(): BookingPlace[] | undefined { return this.entries.pop(); }
  get size(): number { return this.entries.length; }
}
