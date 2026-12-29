// Open Field Service · My work (D52, BL21.6): the technician's home screen in the mobile app, in place
// of the booking list on a phone or tablet. Three tabs:
// - Now: what to do now, large: the visit in progress or on its way, otherwise the next one. A visit not started
//   has Start now: it moves to now, keeps its length and gets the Start Now Status (BL21.15); when that status is
//   a step before In Progress (Traveling), the visit starts when they will be there, after the estimated drive.
//   A visit on its way has directions in the phone's maps app (BL21.20) and Arrived: In Progress, starting then. One in progress has Save this location. Then the
//   rest of today, with the estimated travel before each visit (BL21.11), and the next working day.
// - Jobs, with assigned jobs on (BL21.14): the jobs not booked yet and their total, in the suggested order
//   (overdue, then To Date, priority and age, nearest first among equals); due within two days or overdue is at
//   risk (BL21.9). Each has Start now, Book and Give back; both book up to the end of the working day, and the
//   rest stays in Jobs. Then Available: jobs open for pickup that the technician may do (BL21.5), nearest first,
//   with Take (online only: the first to take it gets it).
// - Calendar (BL21.16): a month (first) or a week at a time: each day's load, its visits with their status (past
//   ones too), and free time from now on, where a job can be booked. Jobs not booked yet aren't on any day.
// Everything is read and written through the Web API, so all but Take works offline (D26) for the days on the
// device. On a form's subgrid, or for a user who isn't a bookable resource, it shows the list's rows as cards.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import {
  addDays, clip, dayNumber, ianaZone, localDate, localTime, localToInstant, resourceTime, totalMinutes, weekday,
  type DateKey, type Interval, type ResourceData, type ResourceTime,
} from "../../shared/availability";
import { loadAvailability } from "../../shared/workhours";
import { addressLine, deviceLinks, type Destination } from "../../shared/directions";
import {
  atRisk, distanceKm, hoursText, isNew, mayDo, nearestQuarter, plan, pointOf, savedDrive, travelSettings, trip, DEFAULT_TRAVEL, SAVED_DRIVE_COLUMNS, TRAVEL_SETTING_COLUMNS,
  type Plan, type PlannedJob, type Point, type SavedDrive, type TravelSettings,
} from "../../shared/planning";

type Entity = Record<string, unknown>;

const P = 583120000;
const FIELD_SERVICE = { Scheduled: P, InProgress: P + 1, Completed: P + 2, Canceled: P + 3 };
const BOOKING_STATUS = { Proposed: P, Committed: P + 1, Canceled: P + 2 };
const PLANNED_BY = { Office: P, Technician: P + 1, Agreement: P + 2 };
const LOCATION = { ResourceAddress: P, OrganizationalUnitAddress: P + 1 };
const REQUIREMENT_ACTIVE = P;
const RESTRICTED = P + 1;
const FMT = "@OData.Community.Display.V1.FormattedValue";
const MINUTE = 60000;
const QUARTER = 15 * MINUTE;
const PLAN_DAYS = 28;
/** The next working day is looked for this many days ahead. */
const NEXT_DAY_LOOKAHEAD = 14;
/** Free time of at least this long offers jobs to book in it. */
const GAP_MINUTES = 60;
const ceilQuarter = (t: number) => Math.ceil(t / QUARTER) * QUARTER;

const cleanId = (id: unknown): string => String(id ?? "").replace(/[{}]/g, "").toLowerCase();
const str = (v: unknown) => (v == null ? "" : String(v));
const fmt = (r: Entity, key: string) => str(r[key + FMT] ?? r[key]);
const iso = (t: number) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
const isoDate = (v: unknown): DateKey | null => (v ? String(v).slice(0, 10) : null);
const anyOf = (column: string, ids: string[]) => ids.map((id) => `${column} eq ${id}`).join(" or ");
const chunks = <T>(list: T[], size = 50): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const asDate = (d: DateKey) => new Date(dayNumber(d) * 86400000);
/** The ISO week number of the week a day is in. */
function isoWeek(d: DateKey): number {
  const t = asDate(d);
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t.getTime() - first.getTime()) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
}
const mondayOf = (d: DateKey): DateKey => addDays(d, -((weekday(d) + 6) % 7));
/** The first day of a day's month, and of the month some months on. */
const monthOf = (d: DateKey): DateKey => `${d.slice(0, 7)}-01`;
function addMonths(month: DateKey, n: number): DateKey {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

interface Status { id: string; name: string; status: number | null; fieldService: number | null }
interface Place { name: string; account: string; accountId: string | null; address: string; city: string; location: Point | null; type: string; incident: string; to: Destination }
interface Visit {
  id: string; name: string; start: number; end: number; statusId: string | null; workOrderId: string | null; workOrderName: string;
  requirementId: string | null; plannedBy: number | null; place: Place | null; drive: SavedDrive | null;
}
interface Job {
  id: string; name: string; workOrderId: string | null; workOrderName: string; minutes: number; fromDate: DateKey | null; toDate: DateKey | null;
  priority: number | null; priorityName: string; createdOn: number | null; assignedOn: number | null; territoryId: string | null; place: Place | null;
  accountId: string | null; etag?: string; km?: number | null;
}
interface Me { id: string; name: string; zone: string; timeZoneCode: number; home: Point | null | "none" }
type View = "now" | "jobs" | "calendar";
/** The Calendar's days: from a day, for some days, with their visits and working time. */
interface Span { from: DateKey; days: number; visits: Visit[]; time: ResourceTime | null; error: string }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function btn(text: string, onClick: () => void, cls = "ofs-mw-btn", title?: string): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  if (title) b.title = title;
  b.addEventListener("click", (ev) => { ev.stopPropagation(); onClick(); });
  return b;
}

export class MyWork implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  /** On a form's subgrid the control lists the rows; on a booking list it is My work. */
  private onForm = false;
  private me: Me | null = null;
  private notResource = false;
  private loading = true;
  private error = "";
  private message: { text: string; error: boolean } | null = null;
  private messageTimer: number | undefined;
  private busy = false;
  private travel: TravelSettings = { ...DEFAULT_TRAVEL };
  private statuses = new Map<string, Status>();
  private visits: Visit[] = [];
  private jobs: Job[] = [];
  private available: Job[] = [];
  private availableNote = "";
  private plan: Plan | null = null;
  /** The technician's time from today on (PLAN_DAYS), with their visits taken out. */
  private hours: ResourceTime | null = null;
  private timeRange: Interval | null = null;
  private loadToken = 0;
  private sheet: HTMLElement | null = null;
  private view: View = "now";
  /** BL21.14: Assigned Jobs and Pickup in Field Service Settings. */
  private assignedJobs = false;
  /** BL21.15: the booking status Start now gives. */
  private startNowStatusId: string | null = null;
  /** The Calendar: a month (first) or a week; the month shown (its first day), the week (its Monday), the day picked in the month. */
  private calendar: "month" | "week" = "month";
  private month: DateKey | null = null;
  private week: DateKey | null = null;
  private picked: DateKey | null = null;
  /** The days the Calendar has loaded, and the ones it is loading. */
  private span: Span | null = null;
  private spanWanted = "";
  private spanToken = 0;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    context.mode.trackContainerResize(true);
    this.root = el("div", "ofs-mw");
    container.appendChild(this.root);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = (context.mode as any).contextInfo;
    this.onForm = !!info?.entityId;
    if (!this.onForm) void this.reload();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const h = context.mode.allocatedHeight;
    this.root.style.height = h && h > 0 ? `${h}px` : "";
    if (this.onForm || this.notResource) this.render();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void { window.clearTimeout(this.messageTimer); }

  // ---------- Reading ----------

  private get offline(): boolean {
    try { return this.context.client.isOffline(); } catch { return false; }
  }

  private async query(entity: string, options: string): Promise<Entity[]> {
    const r = await this.context.webAPI.retrieveMultipleRecords(entity, options, 5000);
    return r.entities as Entity[];
  }

  private async byIds(entity: string, idColumn: string, select: string, ids: string[]): Promise<Entity[]> {
    const out: Entity[] = [];
    for (const part of chunks([...new Set(ids.filter(Boolean))])) out.push(...await this.query(entity, `?$select=${select}&$filter=${anyOf(idColumn, part)}`));
    return out;
  }

  private now(): number { return Date.now(); }
  private today(): DateKey { return localDate(this.now(), this.me?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone); }

  private async reload(): Promise<void> {
    const token = ++this.loadToken;
    this.loading = true;
    this.render();
    try {
      await this.load(token);
      this.error = "";
    } catch (e) {
      if (token !== this.loadToken) return;
      this.error = `Couldn't load your work: ${(e as Error).message}`;
    }
    if (token !== this.loadToken) return;
    this.loading = false;
    this.render();
  }

  private async load(token: number): Promise<void> {
    const userId = cleanId(this.context.userSettings.userId);
    const res = (await this.query("ofs_bookableresource", `?$select=ofs_name,ofs_timezone,ofs_startlocation,_ofs_organizationalunit_value,_ofs_userid_value,_ofs_contactid_value,_ofs_accountid_value&$filter=statecode eq 0 and _ofs_userid_value eq ${userId}`))[0];
    if (!res) { this.notResource = true; return; }
    this.notResource = false;
    const id = cleanId(res.ofs_bookableresourceid);
    const code = typeof res.ofs_timezone === "number" ? res.ofs_timezone : null;
    let zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    try { if (code != null) zone = ianaZone(code); } catch { /* the device's own zone */ }
    const me: Me = { id, name: str(res.ofs_name), zone, timeZoneCode: code ?? -1, home: await this.homeOf(res) };
    const today = localDate(this.now(), zone);
    const range: Interval = { start: localToInstant(today, 0, zone), end: localToInstant(addDays(today, PLAN_DAYS), 0, zone) };

    const [statusRows, requirementStatuses, settings, bookingRows, jobRows, priorities, availability] = await Promise.all([
      this.query("ofs_bookingstatus", "?$select=ofs_name,ofs_status,ofs_fieldservicestatus&$filter=statecode eq 0"),
      this.query("ofs_requirementstatus", "?$select=ofs_status").catch(() => [] as Entity[]),
      this.query("ofs_fieldservicesetting", `?$select=${[...TRAVEL_SETTING_COLUMNS, "ofs_assignedjobsandpickup", "_ofs_startnowstatus_value"].join(",")}&$filter=statecode eq 0&$top=1`)
        .catch(() => this.query("ofs_fieldservicesetting", `?$select=${TRAVEL_SETTING_COLUMNS.join(",")}&$filter=statecode eq 0&$top=1`)).catch(() => [] as Entity[]),
      // A visit started days ago can still be in progress.
      this.query("ofs_bookableresourcebooking", `?$select=ofs_name,ofs_starttime,ofs_endtime,_ofs_bookingstatus_value,_ofs_workorder_value,_ofs_resourcerequirement_value,ofs_plannedby,${SAVED_DRIVE_COLUMNS.join(",")}&$filter=statecode eq 0 and _ofs_resource_value eq ${id} and ofs_endtime gt ${iso(range.start - 7 * 86400000)} and ofs_starttime lt ${iso(range.end)}`),
      this.query("ofs_resourcerequirement", `?$select=ofs_name,_ofs_workorder_value,ofs_duration,ofs_fromdate,ofs_todate,_ofs_priority_value,createdon,ofs_assignedon,_ofs_status_value,_ofs_territory_value&$filter=statecode eq 0 and _ofs_assignedto_value eq ${id}`),
      this.query("ofs_priority", "?$select=ofs_priorityvalue").catch(() => [] as Entity[]),
      loadAvailability((e, o) => this.query(e, o), [{ id, timeZoneCode: code }], range),
    ]);
    if (token !== this.loadToken) return;
    this.travel = travelSettings(settings[0] ?? null);
    this.assignedJobs = settings[0]?.ofs_assignedjobsandpickup === true;
    this.startNowStatusId = cleanId(settings[0]?._ofs_startnowstatus_value) || null;
    this.statuses = new Map(statusRows.map((r) => [cleanId(r.ofs_bookingstatusid), { id: cleanId(r.ofs_bookingstatusid), name: str(r.ofs_name), status: (r.ofs_status as number) ?? null, fieldService: (r.ofs_fieldservicestatus as number) ?? null }]));
    const activeStatus = new Set(requirementStatuses.filter((r) => r.ofs_status === REQUIREMENT_ACTIVE).map((r) => cleanId(r.ofs_requirementstatusid)));
    const priorityValue = new Map(priorities.map((r) => [cleanId(r.ofs_priorityid), typeof r.ofs_priorityvalue === "number" ? r.ofs_priorityvalue : null]));

    // Jobs: active, with work left after their live bookings (BL04.9).
    const mine = !this.assignedJobs ? [] : jobRows.filter((r) => !r._ofs_status_value || !activeStatus.size || activeStatus.has(cleanId(r._ofs_status_value)));
    const booked = mine.length ? await this.byIds("ofs_bookableresourcebooking", "_ofs_resourcerequirement_value", "_ofs_resourcerequirement_value,ofs_duration,_ofs_bookingstatus_value,statecode", mine.map((r) => cleanId(r.ofs_resourcerequirementid))) : [];
    const bookedOf = (reqId: string) => booked.filter((b) => b.statecode === 0 && cleanId(b._ofs_resourcerequirement_value) === reqId && !this.canceled(cleanId(b._ofs_bookingstatus_value)))
      .reduce((s, b) => s + (Number(b.ofs_duration) || 0), 0);
    const places = await this.places([...bookingRows.map((r) => cleanId(r._ofs_workorder_value)), ...mine.map((r) => cleanId(r._ofs_workorder_value))]);
    if (token !== this.loadToken) return;

    this.visits = this.visitsOf(bookingRows, places);
    this.jobs = mine.map((r) => this.jobOf(r, places, priorityValue, bookedOf(cleanId(r.ofs_resourcerequirementid)))).filter((j): j is Job => !!j);
    this.me = me;
    // The Calendar keeps showing its days until they are read again.
    if (this.span) void this.loadSpan(this.span.from, this.span.days);
    this.timeRange = range;
    this.hours = this.timeOf(availability.get(id) ?? null, this.visits, range);
    this.plan = this.workOutPlan();
    if (this.assignedJobs) await this.loadAvailable(token, priorityValue, activeStatus);
    else { this.available = []; this.availableNote = ""; }
  }

  /** The technician's time over a range, with visits taken out. */
  private timeOf(data: ResourceData | null, visits: Visit[], range: Interval): ResourceTime | null {
    if (!data || !this.me) return null;
    try { return resourceTime({ ...data, timeZoneCode: this.me.timeZoneCode, bookings: visits.map((v) => ({ start: v.start, end: v.end })) }, range); } catch { return null; }
  }

  /** The Calendar's days: their visits, past ones and their status too, and working time. Offline: what the device has. */
  private async loadSpan(from: DateKey, days: number): Promise<void> {
    const token = ++this.spanToken;
    const me = this.me!;
    const range: Interval = { start: localToInstant(from, 0, me.zone), end: localToInstant(addDays(from, days), 0, me.zone) };
    try {
      const [rows, availability] = await Promise.all([
        this.query("ofs_bookableresourcebooking", `?$select=ofs_name,ofs_starttime,ofs_endtime,_ofs_bookingstatus_value,_ofs_workorder_value,_ofs_resourcerequirement_value,ofs_plannedby,${SAVED_DRIVE_COLUMNS.join(",")}&$filter=statecode eq 0 and _ofs_resource_value eq ${me.id} and ofs_endtime gt ${iso(range.start)} and ofs_starttime lt ${iso(range.end)}`),
        loadAvailability((e, o) => this.query(e, o), [{ id: me.id, timeZoneCode: me.timeZoneCode }], range).catch(() => new Map<string, ResourceData>()),
      ]);
      const places = await this.places(rows.map((r) => cleanId(r._ofs_workorder_value)));
      if (token !== this.spanToken) return;
      const visits = this.visitsOf(rows, places);
      this.span = { from, days, visits, time: this.timeOf(availability.get(me.id) ?? null, visits, range), error: "" };
    } catch (e) {
      if (token !== this.spanToken) return;
      this.span = { from, days, visits: [], time: null, error: `Couldn't load the calendar: ${(e as Error).message}` };
    }
    this.render();
  }

  /** The Calendar's days when they are loaded; otherwise they start loading, and null. */
  private daysOf(from: DateKey, days: number): Span | null {
    const d = this.span;
    if (d && dayNumber(d.from) <= dayNumber(from) && dayNumber(d.from) + d.days >= dayNumber(from) + days) return d;
    const key = `${from}/${days}`;
    if (this.spanWanted !== key) { this.spanWanted = key; void this.loadSpan(from, days); }
    return null;
  }

  private visitsOf(rows: Entity[], places: Map<string, Place>): Visit[] {
    return rows.map((r) => ({
      id: cleanId(r.ofs_bookableresourcebookingid), name: str(r.ofs_name), start: Date.parse(str(r.ofs_starttime)), end: Date.parse(str(r.ofs_endtime)),
      statusId: cleanId(r._ofs_bookingstatus_value) || null, workOrderId: cleanId(r._ofs_workorder_value) || null, workOrderName: fmt(r, "_ofs_workorder_value"),
      requirementId: cleanId(r._ofs_resourcerequirement_value) || null, plannedBy: (r.ofs_plannedby as number) ?? null, place: places.get(cleanId(r._ofs_workorder_value)) ?? null, drive: savedDrive(r),
    })).filter((v) => !this.canceled(v.statusId)).sort((a, b) => a.start - b.start);
  }

  /** A requirement as a job, with the minutes left; null when its work is all booked. */
  private jobOf(r: Entity, places: Map<string, Place>, priorityValue: Map<string, number | null>, bookedMinutes: number): Job | null {
    const duration = Number(r.ofs_duration) || 0;
    const left = duration > 0 ? Math.max(0, duration - bookedMinutes) : bookedMinutes > 0 ? 0 : 60;
    if (left <= 0) return null;
    const workOrderId = cleanId(r._ofs_workorder_value) || null;
    const place = workOrderId ? places.get(workOrderId) ?? null : null;
    return {
      id: cleanId(r.ofs_resourcerequirementid), name: str(r.ofs_name), workOrderId, workOrderName: fmt(r, "_ofs_workorder_value") || str(r.ofs_name), minutes: left,
      fromDate: isoDate(r.ofs_fromdate), toDate: isoDate(r.ofs_todate), priority: priorityValue.get(cleanId(r._ofs_priority_value)) ?? null, priorityName: fmt(r, "_ofs_priority_value"),
      createdOn: r.createdon ? Date.parse(str(r.createdon)) : null, assignedOn: r.ofs_assignedon ? Date.parse(str(r.ofs_assignedon)) : null,
      territoryId: cleanId(r._ofs_territory_value) || null, place, accountId: place?.accountId ?? null,
      etag: typeof r["@odata.etag"] === "string" ? (r["@odata.etag"] as string) : undefined,
    };
  }

  /** Work orders' customer, address and location. */
  private async places(workOrderIds: string[]): Promise<Map<string, Place>> {
    const rows = await this.byIds("ofs_workorder", "ofs_workorderid", "ofs_name,_ofs_serviceaccount_value,_ofs_workordertype_value,_ofs_primaryincidenttype_value,ofs_address1,ofs_address2,ofs_address3,ofs_city,ofs_postalcode,ofs_stateorprovince,ofs_country,ofs_latitude,ofs_longitude", workOrderIds);
    return new Map(rows.map((r) => [cleanId(r.ofs_workorderid), {
      name: str(r.ofs_name), account: fmt(r, "_ofs_serviceaccount_value"), address: [str(r.ofs_address1), [str(r.ofs_postalcode), str(r.ofs_city)].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      city: str(r.ofs_city), location: pointOf(r.ofs_latitude, r.ofs_longitude), accountId: cleanId(r._ofs_serviceaccount_value) || null,
      type: fmt(r, "_ofs_workordertype_value"), incident: fmt(r, "_ofs_primaryincidenttype_value"), to: this.destination(r),
    }]));
  }

  /** Where directions to a work order go (BL21.20): its position, otherwise its address. */
  private destination(r: Entity): Destination {
    const p = pointOf(r.ofs_latitude, r.ofs_longitude);
    return {
      address: addressLine({ address1: r.ofs_address1, address2: r.ofs_address2, address3: r.ofs_address3, postalCode: r.ofs_postalcode, city: r.ofs_city, state: r.ofs_stateorprovince, country: r.ofs_country }),
      latitude: p?.lat ?? null, longitude: p?.lon ?? null,
    };
  }

  /** Where the technician starts the day (BL21.11): their own address, their organizational unit's, or nowhere. */
  private async homeOf(res: Entity): Promise<Point | null | "none"> {
    const choice = res.ofs_startlocation;
    try {
      if (choice === LOCATION.OrganizationalUnitAddress) {
        if (!res._ofs_organizationalunit_value) return null;
        const u = (await this.byIds("ofs_organizationalunit", "ofs_organizationalunitid", "ofs_latitude,ofs_longitude", [cleanId(res._ofs_organizationalunit_value)]))[0];
        return u ? pointOf(u.ofs_latitude, u.ofs_longitude) : null;
      }
      if (choice !== LOCATION.ResourceAddress) return "none";
      for (const [col, table] of [["_ofs_userid_value", "systemuser"], ["_ofs_contactid_value", "contact"], ["_ofs_accountid_value", "account"]] as const) {
        if (!res[col]) continue;
        const r = (await this.byIds(table, `${table}id`, "address1_latitude,address1_longitude", [cleanId(res[col])]))[0];
        const p = r ? pointOf(r.address1_latitude, r.address1_longitude) : null;
        if (p) return p;
      }
    } catch { /* no location known */ }
    return null;
  }

  /** BL21.5: jobs open for pickup that the technician may do, nearest first. Online only. */
  private async loadAvailable(token: number, priorityValue: Map<string, number | null>, activeStatus: Set<string>): Promise<void> {
    this.available = [];
    this.availableNote = "";
    if (this.offline) { this.availableNote = "Jobs to pick up show when you're online."; return; }
    const me = this.me!;
    const rows = (await this.query("ofs_resourcerequirement", "?$select=ofs_name,_ofs_workorder_value,ofs_duration,ofs_fromdate,ofs_todate,_ofs_priority_value,createdon,_ofs_status_value,_ofs_territory_value&$filter=statecode eq 0 and ofs_openforpickup eq true and _ofs_assignedto_value eq null"))
      .filter((r) => !r._ofs_status_value || !activeStatus.size || activeStatus.has(cleanId(r._ofs_status_value)));
    if (!rows.length) return;
    const ids = rows.map((r) => cleanId(r.ofs_resourcerequirementid));
    const [chars, territories, needs, restricted, places, booked] = await Promise.all([
      this.query("ofs_bookableresourcecharacteristic", `?$select=_ofs_characteristic_value&$filter=statecode eq 0 and _ofs_resource_value eq ${me.id}`),
      this.query("ofs_resourceterritory", `?$select=_ofs_territory_value&$filter=statecode eq 0 and _ofs_resource_value eq ${me.id}`),
      this.byIds("ofs_requirementcharacteristic", "_ofs_resourcerequirement_value", "_ofs_resourcerequirement_value,_ofs_characteristic_value,statecode", ids),
      this.query("ofs_requirementresourcepreference", `?$select=_ofs_workorder_value,_ofs_account_value&$filter=statecode eq 0 and _ofs_bookableresource_value eq ${me.id} and ofs_preferencetype eq ${RESTRICTED}`),
      this.places(rows.map((r) => cleanId(r._ofs_workorder_value))),
      this.byIds("ofs_bookableresourcebooking", "_ofs_resourcerequirement_value", "_ofs_resourcerequirement_value,ofs_duration,_ofs_bookingstatus_value,statecode", ids),
    ]);
    if (token !== this.loadToken) return;
    const tech = { id: me.id, characteristicIds: chars.map((c) => cleanId(c._ofs_characteristic_value)), territoryIds: territories.map((t) => cleanId(t._ofs_territory_value)) };
    const restrictedWorkOrders = new Set(restricted.map((r) => cleanId(r._ofs_workorder_value)).filter(Boolean));
    const restrictedAccounts = new Set(restricted.map((r) => cleanId(r._ofs_account_value)).filter(Boolean));
    const bookedOf = (reqId: string) => booked.filter((b) => b.statecode === 0 && cleanId(b._ofs_resourcerequirement_value) === reqId && !this.canceled(cleanId(b._ofs_bookingstatus_value)))
      .reduce((s, b) => s + (Number(b.ofs_duration) || 0), 0);
    const from = me.home !== "none" ? me.home : null;
    this.available = rows.map((r) => this.jobOf(r, places, priorityValue, bookedOf(cleanId(r.ofs_resourcerequirementid)))).filter((j): j is Job => !!j).filter((j) => {
      const restrictedHere = (j.workOrderId && restrictedWorkOrders.has(j.workOrderId)) || (j.accountId && restrictedAccounts.has(j.accountId));
      return mayDo({ territoryId: j.territoryId, characteristicIds: needs.filter((n) => n.statecode === 0 && cleanId(n._ofs_resourcerequirement_value) === j.id).map((n) => cleanId(n._ofs_characteristic_value)),
        restrictedIds: restrictedHere ? [me.id] : [] }, tech);
    }).map((j) => ({ ...j, km: from && j.place?.location ? distanceKm(from, j.place.location) : null }))
      .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || (a.toDate ?? "9999").localeCompare(b.toDate ?? "9999"));
  }

  /** BL21.6: the suggested order and when each job would be done, after the visits and with travel. */
  private workOutPlan(): Plan | null {
    const me = this.me!;
    const time = this.hours;
    if (!time) return null;
    const live = this.visits.filter((v) => this.fieldService(v.statusId) !== FIELD_SERVICE.Completed || v.end > this.now());
    try {
      return plan({
        jobs: this.jobs.map((j) => ({ id: j.id, minutes: j.minutes, fromDate: j.fromDate, toDate: j.toDate, priority: j.priority, createdOn: j.createdOn, location: j.place?.location ?? null })),
        time, visits: live.map((v) => ({ start: v.start, end: v.end, location: v.place?.location ?? null, drive: v.drive })), home: me.home, zone: me.zone, now: this.now(), travel: this.travel,
      });
    } catch { return null; }
  }

  private status(id: string | null): Status | undefined { return id ? this.statuses.get(id) : undefined; }
  private canceled(id: string | null): boolean { return this.status(id)?.status === BOOKING_STATUS.Canceled || this.status(id)?.fieldService === FIELD_SERVICE.Canceled; }
  private fieldService(id: string | null): number | null { return this.status(id)?.fieldService ?? null; }

  /** A booking status for new bookings: In Progress for Arrived, Scheduled for Plan; by name when several fit. */
  private statusFor(fieldService: number, name: string): string | null {
    const fits = [...this.statuses.values()].filter((s) => s.fieldService === fieldService && s.status !== BOOKING_STATUS.Canceled && s.status !== BOOKING_STATUS.Proposed);
    return (fits.find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? fits[0])?.id ?? null;
  }

  /** BL21.15: the status Start now gives: the Start Now Status when it is active, otherwise In Progress. */
  private startStatus(): Status | null {
    const chosen = this.startNowStatusId ? this.statuses.get(this.startNowStatusId) : undefined;
    if (chosen && !this.canceled(chosen.id)) return chosen;
    const id = this.statusFor(FIELD_SERVICE.InProgress, "In Progress");
    return id ? this.statuses.get(id) ?? null : null;
  }

  /** On the way: the visit has the Start Now Status, and that isn't the In Progress status itself. Arrived makes it In Progress. */
  private onTheWay(v: Visit): boolean {
    const start = this.startStatus();
    return !!start && v.statusId === start.id && start.id !== this.statusFor(FIELD_SERVICE.InProgress, "In Progress");
  }

  /** Not started yet: Scheduled, or a status that says nothing. */
  private notStarted(v: Visit): boolean {
    const fs = this.fieldService(v.statusId);
    return fs == null || fs === FIELD_SERVICE.Scheduled;
  }

  // ---------- The working day ----------

  /** The end of the working day a moment is in: the last working block of that day that ends after it. */
  private endOfDay(start: number, available: Interval[]): number | null {
    const next = localToInstant(addDays(localDate(start, this.me!.zone), 1), 0, this.me!.zone);
    const blocks = available.filter((a) => a.end > start && a.start < next);
    return blocks.length ? Math.max(...blocks.map((b) => b.end)) : null;
  }

  /** Working time around a moment: from what is loaded, or read for that day. */
  private async availableAround(start: number): Promise<Interval[] | null> {
    if (this.hours && this.timeRange && start >= this.timeRange.start && start < this.timeRange.end) return this.hours.available;
    const me = this.me!;
    const day = localDate(start, me.zone);
    const range = { start: localToInstant(day, 0, me.zone), end: localToInstant(addDays(day, 2), 0, me.zone) };
    try {
      const data = (await loadAvailability((e, o) => this.query(e, o), [{ id: me.id, timeZoneCode: me.timeZoneCode }], range)).get(me.id);
      return data ? resourceTime({ ...data, timeZoneCode: me.timeZoneCode, bookings: [] }, range).available : null;
    } catch { return null; }
  }

  /**
   * Gap 14: a booking for a job ends at the end of the working day at the latest. The rest of the work
   * stays with the job, in Jobs. Outside working time, or with under 15 minutes left of the day, it isn't cut.
   */
  private cut(start: number, minutes: number, available: Interval[] | null): { end: number; rest: number } {
    const full = start + minutes * MINUTE;
    const dayEnd = available ? this.endOfDay(start, available) : null;
    if (dayEnd == null || dayEnd >= full || dayEnd - start < QUARTER) return { end: full, rest: 0 };
    return { end: dayEnd, rest: Math.round((full - dayEnd) / MINUTE) };
  }

  /** Gap 20: the next day with working time or visits, within two weeks; tomorrow when none is known. */
  private nextDay(): DateKey {
    const today = this.today();
    const z = this.me!.zone;
    for (let i = 1; i <= NEXT_DAY_LOOKAHEAD; i++) {
      const d = addDays(today, i);
      const range = { start: localToInstant(d, 0, z), end: localToInstant(addDays(d, 1), 0, z) };
      if (this.visits.some((v) => localDate(v.start, z) === d)) return d;
      if (this.hours?.available.some((a) => a.start < range.end && a.end > range.start)) return d;
    }
    return addDays(today, 1);
  }

  // ---------- Writing ----------

  private say(text: string, error = false): void {
    window.clearTimeout(this.messageTimer);
    this.message = { text, error };
    this.render();
    if (!error) this.messageTimer = window.setTimeout(() => { this.message = null; this.render(); }, 5000);
  }

  private async act(work: () => Promise<string | null>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.closeSheet();
    this.render();
    let text: string | null = null;
    let failed = "";
    try { text = await work(); } catch (e) { failed = (e as Error).message; }
    this.busy = false;
    // Reload also after a failure: the record may have changed (someone else took the job first).
    await this.reload();
    if (failed) this.say(failed, true);
    else if (text) this.say(text);
  }

  /**
   * BL21.6: Start books the job now with the Start Now Status (BL21.15), from the chosen quarter hour, for the
   * work left up to the end of the working day.
   */
  private start(job: Job, startAt: number): Promise<void> {
    return this.act(async () => {
      const status = this.startStatus();
      if (!status) throw new Error("There is no active booking status for In Progress. Ask the office to add one.");
      const { end, rest } = this.cut(startAt, job.minutes, await this.availableAround(startAt));
      await this.context.webAPI.createRecord("ofs_bookableresourcebooking", {
        "ofs_ResourceRequirement@odata.bind": `/ofs_resourcerequirements(${job.id})`, "ofs_Resource@odata.bind": `/ofs_bookableresources(${this.me!.id})`,
        "ofs_BookingStatus@odata.bind": `/ofs_bookingstatuses(${status.id})`, ofs_starttime: iso(startAt), ofs_endtime: iso(end), ofs_plannedby: PLANNED_BY.Technician,
      });
      return `Started ${job.workOrderName}${rest ? `. ${hoursText(rest)} stays in Jobs` : ""}.`;
    });
  }

  /** BL21.6: Book books the job at a chosen time, Scheduled, up to the end of that working day. */
  private planAt(job: Job, startAt: number): Promise<void> {
    return this.act(async () => {
      const { end, rest } = this.cut(startAt, job.minutes, await this.availableAround(startAt));
      await this.book(job, startAt, end);
      return `Booked ${job.workOrderName} for ${this.dayText(localDate(startAt, this.me!.zone))} ${this.time(startAt)}${rest ? `. ${hoursText(rest)} stays in Jobs` : ""}.`;
    });
  }

  /** A Scheduled booking of a job, planned by the technician. */
  private async book(job: Job, start: number, end: number): Promise<void> {
    const status = this.statusFor(FIELD_SERVICE.Scheduled, "Scheduled");
    await this.context.webAPI.createRecord("ofs_bookableresourcebooking", {
      "ofs_ResourceRequirement@odata.bind": `/ofs_resourcerequirements(${job.id})`, "ofs_Resource@odata.bind": `/ofs_bookableresources(${this.me!.id})`,
      ...(status ? { "ofs_BookingStatus@odata.bind": `/ofs_bookingstatuses(${status})` } : {}),
      ofs_starttime: iso(start), ofs_endtime: iso(end), ofs_plannedby: PLANNED_BY.Technician,
    });
  }

  /** Free time in the Calendar: book a job there. */
  private bookInGap(job: Job, start: number): Promise<void> {
    return this.act(async () => {
      await this.book(job, start, start + job.minutes * MINUTE);
      return `Booked ${job.workOrderName} for ${this.dayText(localDate(start, this.me!.zone))} ${this.time(start)}.`;
    });
  }

  /**
   * BL21.6, BL21.15: Start now on a visit not started: it moves to now (the nearest quarter hour), keeps its
   * length, gets the Start Now Status, and is planned by the technician from then on.
   */
  private startNow(v: Visit, start: number): Promise<void> {
    return this.act(async () => {
      const status = this.startStatus();
      if (!status) throw new Error("There is no active booking status for In Progress. Ask the office to add one.");
      await this.context.webAPI.updateRecord("ofs_bookableresourcebooking", v.id, {
        ofs_starttime: iso(start), ofs_endtime: iso(start + (v.end - v.start)), "ofs_BookingStatus@odata.bind": `/ofs_bookingstatuses(${status.id})`, ofs_plannedby: PLANNED_BY.Technician,
      });
      return `${v.workOrderName || v.name}: ${status.name}.`;
    });
  }

  /** Arrived: the visit on its way becomes In Progress and starts now, keeping its length. */
  private arrived(v: Visit): Promise<void> {
    return this.act(async () => {
      const status = this.statusFor(FIELD_SERVICE.InProgress, "In Progress");
      if (!status) throw new Error("There is no active booking status for In Progress. Ask the office to add one.");
      const at = Math.floor(this.now() / MINUTE) * MINUTE;
      await this.context.webAPI.updateRecord("ofs_bookableresourcebooking", v.id, {
        ofs_starttime: iso(at), ofs_endtime: iso(at + (v.end - v.start)), "ofs_BookingStatus@odata.bind": `/ofs_bookingstatuses(${status})`,
      });
      return `${v.workOrderName || v.name} is in progress.`;
    });
  }

  /**
   * BL21.11, BL21.15: when they will be there, leaving at a time: with an on-the-way Start Now Status, after the
   * drive from the visit before it that day (otherwise from where they start); else at once. The drive is the visit's
   * own from Azure Maps while they come from the same place as planned (BL21.19), otherwise the estimate.
   */
  private arrival(leave: number, to: Point | null | undefined, visit?: Visit): number {
    if (!this.onTheWayStatus() || !this.travel.on) return leave;
    const day = localDate(leave, this.me!.zone);
    // A visit they have started counts too: finished early, its End Time is still to come.
    const begun = (o: Visit) => o.end <= leave || (o.start <= leave && [FIELD_SERVICE.InProgress, FIELD_SERVICE.Completed].includes(this.fieldService(o.statusId) ?? -1));
    const before = this.visits.filter((o) => o.id !== visit?.id && begun(o) && localDate(o.start, this.me!.zone) === day).sort((a, b) => a.start - b.start).pop();
    if (this.travel.routes && visit?.drive) {
      const planned = this.visits.filter((o) => o.id !== visit.id && o.end <= visit.start && localDate(o.end, this.me!.zone) === localDate(visit.start, this.me!.zone)).sort((a, b) => a.start - b.start).pop();
      if (planned?.id === before?.id) return leave + visit.drive.minutes * MINUTE;
    }
    return leave + trip(before ? before.place?.location ?? null : this.me!.home, to ?? null, this.travel).minutes * MINUTE;
  }

  /** Give back: the job is no longer the technician's, and goes back to the office to plan. */
  private giveBack(job: Job): Promise<void> {
    return this.act(async () => {
      await this.context.webAPI.updateRecord("ofs_resourcerequirement", job.id, { "ofs_AssignedTo@odata.bind": null });
      return `Gave ${job.workOrderName} back to the office.`;
    });
  }

  /**
   * BL21.5: Take, online only. The update carries the version read with the list (If-Match), so when two
   * technicians take the same job, the first one gets it and the other is told.
   */
  private take(job: Job): Promise<void> {
    return this.act(async () => {
      if (this.offline) throw new Error("Taking a job needs a connection.");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const base = ((this.context as any).page?.getClientUrl?.() as string | undefined) ?? window.location.origin;
      const res = await fetch(`${base.replace(/\/+$/, "")}/api/data/v9.2/ofs_resourcerequirements(${job.id})`, {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json", "OData-Version": "4.0", "OData-MaxVersion": "4.0", "If-Match": job.etag ?? "*" },
        body: JSON.stringify({ "ofs_AssignedTo@odata.bind": `/ofs_bookableresources(${this.me!.id})` }),
      });
      if (res.status === 412) throw new Error(`Someone else took ${job.workOrderName} first.`);
      if (!res.ok) {
        let text = `${res.status}`;
        try { text = ((await res.json()) as { error?: { message?: string } }).error?.message ?? text; } catch { /* the status will do */ }
        throw new Error(`Couldn't take ${job.workOrderName}: ${text}`);
      }
      return `${job.workOrderName} is yours.`;
    });
  }

  /** Save this location: the device's position becomes the work order's latitude and longitude (BL21.11). */
  private saveLocation(v: Visit): Promise<void> {
    return this.act(async () => {
      if (!v.workOrderId) throw new Error("The visit has no work order.");
      const pos = await this.context.device.getCurrentPosition() as unknown as { coords?: { latitude: number; longitude: number } };
      const c = pos?.coords;
      if (!c || !pointOf(c.latitude, c.longitude)) throw new Error("The device didn't give a position.");
      await this.context.webAPI.updateRecord("ofs_workorder", v.workOrderId, { ofs_latitude: Math.round(c.latitude * 1e5) / 1e5, ofs_longitude: Math.round(c.longitude * 1e5) / 1e5 });
      return `Saved this location for ${v.workOrderName}.`;
    });
  }

  private open(entityName: string, entityId: string): void {
    void this.context.navigation.openForm({ entityName, entityId });
  }

  // ---------- Drawing ----------

  private time(t: number): string {
    return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", timeZone: this.me?.zone }).format(new Date(t));
  }
  private dateText(d: DateKey): string {
    return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(asDate(d));
  }
  private dayText(d: DateKey): string {
    const today = this.today();
    if (d === today) return "Today";
    if (d === addDays(today, 1)) return "Tomorrow";
    return this.dateText(d);
  }
  private when(t: number): string { return `${this.dayText(localDate(t, this.me!.zone))} ${this.time(t)}`; }
  private dayRange(d: DateKey): Interval { return { start: localToInstant(d, 0, this.me!.zone), end: localToInstant(addDays(d, 1), 0, this.me!.zone) }; }

  private render(): void {
    if (this.onForm || this.notResource) { this.renderList(); return; }
    const root = this.root;
    const scroll = root.scrollTop;
    root.replaceChildren();
    root.classList.toggle("ofs-mw-busy", this.busy);
    const head = el("div", "ofs-mw-head");
    head.append(el("h1", "ofs-mw-title", "My work"), el("span", "ofs-mw-spacer"));
    if (this.offline) head.append(el("span", "ofs-mw-offline", "Offline"));
    head.append(btn("↻", () => void this.reload(), "ofs-mw-iconbtn", "Refresh"));
    root.append(head);
    // BL21.14: Jobs only while assigned jobs are on.
    if (this.view === "jobs" && !this.assignedJobs) this.view = "now";
    const tabs = el("div", "ofs-mw-tabs");
    tabs.setAttribute("role", "tablist");
    const views: [View, string][] = [["now", "Now"], ...(this.assignedJobs ? [["jobs", "Jobs"] as [View, string]] : []), ["calendar", "Calendar"]];
    for (const [view, label] of views) {
      const t = btn(label, () => this.show(view), `ofs-mw-tab${this.view === view ? " ofs-mw-on" : ""}`);
      if (view === "jobs" && this.jobs.length) t.append(el("span", "ofs-mw-count", String(this.jobs.length)));
      t.setAttribute("role", "tab");
      t.setAttribute("aria-selected", String(this.view === view));
      tabs.append(t);
    }
    root.append(tabs);
    // A success floats at the bottom, so the cards don't move under the finger; an error stays at the top.
    if (this.message) {
      const m = el("div", `ofs-mw-message${this.message.error ? " ofs-mw-error" : " ofs-mw-toast"}`, this.message.text);
      m.setAttribute("role", "status");
      root.append(m);
    }
    if (this.error) { root.append(el("div", "ofs-mw-message ofs-mw-error", this.error)); }
    if (this.loading && !this.me) { root.append(el("div", "ofs-mw-empty", "Loading…")); return; }
    if (!this.me) return;
    if (this.view === "now") root.append(...this.nowView());
    else if (this.view === "jobs") root.append(this.jobsSection(), this.availableSection());
    else root.append(...this.calendarView());
    if (this.sheet) root.append(this.sheet);
    root.scrollTop = scroll;
  }

  private show(view: View): void {
    this.view = view;
    this.render();
    this.root.scrollTop = 0;
  }

  private section(title: string, count?: number): HTMLElement {
    const s = el("section", "ofs-mw-section");
    s.append(el("h2", "ofs-mw-h2", count != null ? `${title} (${count})` : title));
    return s;
  }

  private placeLine(p: Place | null): HTMLElement {
    return el("div", "ofs-mw-muted", p ? [p.account, p.address].filter(Boolean).join(" · ") : "");
  }

  /** The status of a visit as a pill: done, in progress, on the way or booked. */
  private pill(v: Visit): HTMLElement {
    const fs = this.fieldService(v.statusId);
    const kind = fs === FIELD_SERVICE.Completed ? "done" : this.onTheWay(v) ? "way" : fs === FIELD_SERVICE.InProgress ? "going" : "booked";
    return el("span", `ofs-mw-pill ofs-mw-pill-${kind}`, this.status(v.statusId)?.name ?? "Booked");
  }

  /** A visit: its time, status, place and who planned it, and what can be done with it now. Large on Now, with what it is. */
  private visitCard(v: Visit, canStart: boolean, large = false): HTMLElement {
    const fs = this.fieldService(v.statusId);
    const done = fs === FIELD_SERVICE.Completed;
    const way = this.onTheWay(v);
    const going = fs === FIELD_SERVICE.InProgress && !way;
    const card = el("div", `ofs-mw-card${done ? " ofs-mw-done" : going ? " ofs-mw-now" : way ? " ofs-mw-way" : ""}${large ? " ofs-mw-large" : ""}`);
    card.addEventListener("click", () => this.open("ofs_bookableresourcebooking", v.id));
    const top = el("div", "ofs-mw-row");
    const day = localDate(v.start, this.me!.zone);
    top.append(el("span", "ofs-mw-time", `${day === this.today() || !large ? "" : `${this.dayText(day)} `}${this.time(v.start)}–${this.time(v.end)}`), el("span", "ofs-mw-spacer"), this.pill(v));
    card.append(top, el("div", "ofs-mw-strong", v.workOrderName || v.name), this.placeLine(v.place));
    if (large && (v.place?.type || v.place?.incident)) card.append(el("div", "ofs-mw-muted", [v.place.type, v.place.incident].filter(Boolean).join(" · ")));
    if (v.plannedBy === PLANNED_BY.Technician) card.append(el("div", "ofs-mw-by", "Planned by you"));
    if (going) {
      if (v.workOrderId && !v.place?.location) card.append(btn("Save this location", () => void this.saveLocation(v), "ofs-mw-link", "Use this device's position as the work order's location, for travel estimates"));
    } else if (way) {
      // BL21.20: the way there, in the phone's own maps app. Nothing when the work order has no address.
      const links = v.place ? deviceLinks(v.place.to) : [];
      if (links.length) {
        const maps = el("div", "ofs-mw-actions");
        for (const l of links) maps.append(btn(`➤ ${l.label}`, () => this.context.navigation.openUrl(l.url), "ofs-mw-btn ofs-mw-maps", `Directions in ${l.label}`));
        card.append(maps);
      }
      const actions = el("div", "ofs-mw-actions");
      actions.append(btn("Arrived", () => void this.arrived(v), "ofs-mw-btn ofs-mw-primary", "You're there: the visit is in progress"));
      card.append(actions);
    } else if (canStart && this.notStarted(v)) {
      const actions = el("div", "ofs-mw-actions");
      const status = this.startStatus();
      actions.append(btn("Start now", () => this.openStartNow(v), "ofs-mw-btn ofs-mw-primary", `Move it to now and set it to ${status?.name ?? "In Progress"}`));
      card.append(actions);
    }
    return card;
  }

  /** The travel line in front of a visit (BL21.11, BL21.19). "~" marks an estimate. */
  private travelLine(v: Visit): HTMLElement | null {
    const travel = this.plan?.visitTravel.find((t) => t.end === v.start);
    if (!this.travel.on || !travel || travel.trip.minutes <= 0) return null;
    return el("div", "ofs-mw-travel", `🚗 ${travel.trip.route ? "" : "~"}${travel.trip.minutes} min${travel.trip.km != null ? ` · ${Math.round(travel.trip.km)} km` : travel.trip.allowance ? " (location unknown)" : ""}`);
  }

  // ---------- Now ----------

  /**
   * What to do now, large: the visit in progress or on its way, otherwise the first one not started (also one whose
   * time has passed). Then the rest of today, and the next working day.
   */
  private nowView(): HTMLElement[] {
    const today = this.today();
    const z = this.me!.zone;
    const active = (v: Visit) => this.onTheWay(v) || this.fieldService(v.statusId) === FIELD_SERVICE.InProgress;
    // A visit started on an earlier day and still in progress belongs to today too.
    const list = this.visits.filter((v) => localDate(v.start, z) === today || (v.start < this.now() && active(v)));
    const focus = list.find(active) ?? list.find((v) => this.notStarted(v)) ?? null;
    const top = this.section(focus && !active(focus) ? "Next" : "Now");
    if (focus) {
      const line = this.travelLine(focus);
      if (line) top.append(line);
      top.append(this.visitCard(focus, true, true));
    } else {
      top.append(el("div", "ofs-mw-empty", list.length ? "Nothing more booked today." : "No visits booked today."));
      if (this.assignedJobs && this.jobs.length) top.append(this.notBookedLine());
    }
    const out: HTMLElement[] = [top];
    const rest = list.filter((v) => v !== focus);
    if (rest.length) {
      const s = this.section(`Today · ${this.dateText(today)}`);
      for (const v of rest) {
        const line = this.travelLine(v);
        if (line) s.append(line);
        s.append(this.visitCard(v, true));
      }
      out.push(s);
    }
    out.push(this.nextDaySection());
    return out;
  }

  /** Gap 20: tomorrow, or the next working day when tomorrow is a day off, with Start now. */
  private nextDaySection(): HTMLElement {
    const d = this.nextDay();
    const z = this.me!.zone;
    const tomorrow = d === addDays(this.today(), 1);
    const list = this.visits.filter((v) => localDate(v.start, z) === d);
    const s = this.section(tomorrow ? `Tomorrow · ${this.dateText(d)}` : `Next working day · ${this.dateText(d)}`);
    if (!list.length) { s.append(el("div", "ofs-mw-empty", "Nothing booked yet.")); return s; }
    for (const v of list) {
      const line = this.travelLine(v);
      if (line) s.append(line);
      s.append(this.visitCard(v, true));
    }
    return s;
  }

  /** The jobs not booked yet, in total: they aren't on any day. It opens Jobs. */
  private notBookedLine(): HTMLElement {
    const total = btn("", () => this.show("jobs"), "ofs-mw-total", "Show your jobs");
    total.append(el("span", "ofs-mw-strong", "Not booked yet"), el("span", "ofs-mw-spacer"), el("span", "ofs-mw-totalhours", this.jobsTotal()), el("span", "ofs-mw-muted", "›"));
    return total;
  }

  private jobsTotal(): string {
    return `${this.jobs.length} job${this.jobs.length === 1 ? "" : "s"} · ${hoursText(this.jobs.reduce((sum, j) => sum + j.minutes, 0))}`;
  }

  // ---------- Jobs ----------

  private jobsSection(): HTMLElement {
    const s = this.section("My jobs");
    if (!this.jobs.length) { s.append(el("div", "ofs-mw-empty", "No jobs assigned to you.")); return s; }
    s.append(el("div", "ofs-mw-jobstotal", `${this.jobsTotal()} not booked yet`));
    this.orderedJobs().forEach(({ job, planned }, i) => s.append(this.jobCard(job, planned, i + 1)));
    return s;
  }

  /** The jobs in the suggested order, those the plan has no room for last. */
  private orderedJobs(): { job: Job; planned: PlannedJob | null }[] {
    const planned = new Map((this.plan?.jobs ?? []).map((p) => [p.id, p]));
    const order = [...(this.plan?.jobs ?? []).map((p) => p.id), ...this.jobs.map((j) => j.id).filter((id) => !planned.has(id))];
    return order.map((id) => ({ job: this.jobs.find((x) => x.id === id), planned: planned.get(id) ?? null })).filter((x): x is { job: Job; planned: PlannedJob | null } => !!x.job);
  }

  /** When a job is due. Not fully booked, it is at risk when due within two days or overdue (BL21.9). */
  private dueText(j: Job): { text: string; risk: boolean } {
    if (!j.toDate) return { text: "No due date", risk: false };
    const risk = atRisk(j.toDate, this.today());
    if (dayNumber(j.toDate) < dayNumber(this.today())) return { text: `Overdue since ${this.dayText(j.toDate)}`, risk };
    return { text: `Due ${this.dayText(j.toDate)}`, risk };
  }

  /** A job opens its work order: that is where the technician reads what to do. */
  private openJob(j: Job): void {
    if (j.workOrderId) this.open("ofs_workorder", j.workOrderId);
    else this.open("ofs_resourcerequirement", j.id);
  }

  private jobCard(j: Job, p: PlannedJob | null, order: number): HTMLElement {
    const due = this.dueText(j);
    const card = el("div", `ofs-mw-card${due.risk ? " ofs-mw-risk" : ""}`);
    card.addEventListener("click", () => this.openJob(j));
    card.append(...this.jobInfo(j, due, order));
    const actions = el("div", "ofs-mw-actions");
    actions.append(
      btn("Start now", () => this.openStart(j), "ofs-mw-btn ofs-mw-primary", `Books it ${this.startStatus()?.name ?? "In Progress"} from now`),
      btn("Book", () => this.openPlan(j, p), "ofs-mw-btn", "Pick a day and time for it"),
      btn("Give back", () => this.openGiveBack(j), "ofs-mw-btn ofs-mw-quiet", "Hand it back to the office"));
    card.append(actions);
    return card;
  }

  /** What a technician decides on: the work order and its type, the customer, where it is, what it is, how long and when it's due. */
  private jobInfo(j: Job, due = this.dueText(j), order?: number): HTMLElement[] {
    const top = el("div", "ofs-mw-row");
    if (order) top.append(el("span", "ofs-mw-order", String(order)));
    top.append(el("span", "ofs-mw-strong", j.workOrderName));
    if (isNew(j.assignedOn, this.now())) top.append(el("span", "ofs-mw-new", "New"));
    top.append(el("span", "ofs-mw-spacer"));
    if (j.place?.type) top.append(el("span", "ofs-mw-type", j.place.type));
    const out = [top];
    if (j.place?.account) out.push(el("div", "ofs-mw-customer", j.place.account));
    out.push(el("div", "ofs-mw-muted ofs-mw-where", `📍 ${j.place?.address || j.place?.city || "No address"}`));
    out.push(el("div", due.risk ? "ofs-mw-riskline" : "ofs-mw-muted", [j.place?.incident, hoursText(j.minutes), due.text].filter(Boolean).join(" · ")));
    return out;
  }

  private availableSection(): HTMLElement {
    const s = this.section("Available", this.available.length || undefined);
    if (this.availableNote) { s.append(el("div", "ofs-mw-empty", this.availableNote)); return s; }
    if (!this.available.length) { s.append(el("div", "ofs-mw-empty", "No jobs open for pickup that you can do.")); return s; }
    for (const j of this.available) {
      const card = el("div", "ofs-mw-card");
      card.addEventListener("click", () => this.openJob(j));
      const top = el("div", "ofs-mw-row");
      top.append(el("span", "ofs-mw-strong", j.workOrderName), el("span", "ofs-mw-spacer"), el("span", "ofs-mw-muted", hoursText(j.minutes)));
      const due = this.dueText(j);
      card.append(top, this.placeLine(j.place), el("div", due.risk ? "ofs-mw-riskline" : "ofs-mw-muted", `${j.km != null ? `${j.km < 10 ? (Math.round(j.km * 10) / 10) : Math.round(j.km)} km away · ` : ""}${due.text}`));
      const actions = el("div", "ofs-mw-actions");
      const take = btn("Take", () => void this.take(j), "ofs-mw-btn ofs-mw-primary", "Make it yours. The first to take it gets it.");
      take.disabled = this.offline;
      actions.append(take);
      card.append(actions);
      s.append(card);
    }
    return s;
  }

  // ---------- Calendar (BL21.16) ----------

  /**
   * A day's load: working time, booked visits and the travel to them. Free is the working time from now on that
   * nothing is booked in. Jobs not booked yet aren't on any day.
   */
  private dayLoad(d: DateKey, visits: Visit[], time: ResourceTime | null): { available: number; booked: number; travel: number; free: number; past: boolean; working: boolean; over: boolean } {
    const range = this.dayRange(d);
    const past = d < this.today();
    const planned = !past ? this.plan?.days.get(d) : undefined;
    const available = time ? totalMinutes(clip(time.available, range)) : planned?.available ?? 0;
    const overlap = (a: Interval) => Math.max(0, Math.min(a.end, range.end) - Math.max(a.start, range.start)) / MINUTE;
    const booked = visits.reduce((sum, v) => sum + overlap(v), 0);
    const travel = past || !this.travel.on || !this.plan ? 0 : this.plan.visitTravel.reduce((sum, t) => sum + overlap(t), 0);
    const free = past || !time ? 0 : totalMinutes(clip(time.free, { start: Math.max(range.start, this.now()), end: range.end }));
    // Today once its working time is over counts as past for the number.
    const over = past || (d === this.today() && !!time && totalMinutes(clip(time.available, { start: Math.max(range.start, this.now()), end: range.end })) === 0);
    return { available, booked, travel, free, past, working: available > 0, over };
  }

  /** A start and end, one above the other, so the rest of a narrow row is left for the name. */
  private when2(start: number, end: number): HTMLElement {
    const w = el("div", "ofs-mw-when");
    w.append(el("span", "ofs-mw-time", this.time(start)), el("span", "ofs-mw-muted", this.time(end)));
    return w;
  }

  private calendarView(): HTMLElement[] {
    const head = el("div", "ofs-mw-calhead");
    const modes = el("div", "ofs-mw-seg");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "Month or week");
    for (const [mode, label] of [["month", "Month"], ["week", "Week"]] as const) {
      // The other one opens on the same time: the week of the day picked, the month of the week.
      const b = btn(label, () => {
        if (mode === this.calendar) return;
        if (mode === "week") this.week = this.picked ? mondayOf(this.picked) : this.month ? mondayOf(this.month) : null;
        else { this.month = this.week ? monthOf(this.week) : null; this.picked = this.week; }
        this.calendar = mode;
        this.render();
      }, `ofs-mw-segbtn${this.calendar === mode ? " ofs-mw-on" : ""}`);
      b.setAttribute("aria-pressed", String(this.calendar === mode));
      modes.append(b);
    }
    head.append(modes, el("span", "ofs-mw-spacer"));
    const out: HTMLElement[] = [head];
    if (this.assignedJobs && this.jobs.length) out.push(this.notBookedLine());
    out.push(...(this.calendar === "month" ? this.monthView(head) : this.weekView(head)));
    return out;
  }

  /** A day as a button: its load as a bar, and its free hours from now on; Off on a day off. */
  private dayCell(d: DateKey, l: ReturnType<MyWork["dayLoad"]>, onClick: () => void, cls: string, withWeekday: boolean): HTMLButtonElement {
    const cell = btn("", onClick, `ofs-mw-stripday${cls}${d === this.today() ? " ofs-mw-today" : ""}${!l.working ? " ofs-mw-off" : ""}${l.past ? " ofs-mw-past" : ""}`, this.dateText(d));
    const total = Math.max(l.available, l.booked + l.travel, 1);
    const bar = el("div", "ofs-mw-load");
    const seg = (minutes: number, c: string) => { if (minutes >= 1) { const x = el("div", c); x.style.width = `${(minutes / total) * 100}%`; bar.append(x); } };
    seg(l.booked, "ofs-mw-seg-booked"); seg(l.travel, "ofs-mw-seg-travel");
    if (withWeekday) cell.append(el("span", "ofs-mw-wd", new Intl.DateTimeFormat(undefined, { weekday: "narrow", timeZone: "UTC" }).format(asDate(d))));
    cell.append(el("span", "ofs-mw-dn", String(Number(d.slice(8, 10)))),
      l.working || l.booked ? bar : el("span", "ofs-mw-load ofs-mw-load-off"),
      el("span", "ofs-mw-dl", !l.working && !l.booked ? "Off" : l.over ? "" : l.free >= 30 ? `${hoursText(l.free).replace(" h", "")} h` : "Full"));
    return cell;
  }

  private loadingOr(data: Span | null, out: HTMLElement[]): data is Span {
    if (!data) { out.push(el("div", "ofs-mw-empty", "Loading…")); return false; }
    if (data.error) out.push(el("div", "ofs-mw-message ofs-mw-error", data.error));
    if (this.offline) out.push(el("div", "ofs-mw-muted ofs-mw-note", "Offline: the visits on this device, from two weeks back to a week ahead."));
    return true;
  }

  /** A month: each day's load; the day picked shows its visits and free time below. */
  private monthView(head: HTMLElement): HTMLElement[] {
    const z = this.me!.zone;
    const today = this.today();
    const thisMonth = monthOf(today);
    const month = this.month ?? thisMonth;
    const next = addMonths(month, 1);
    const from = mondayOf(month);
    const count = dayNumber(addDays(mondayOf(addDays(next, -1)), 7)) - dayNumber(from);
    const go = (m: DateKey | null) => { this.month = m; this.picked = null; this.render(); };
    if (month !== thisMonth) head.append(btn("Today", () => go(null), "ofs-mw-btn ofs-mw-small", "Back to this month"));
    const nav = el("div", "ofs-mw-weeknav");
    nav.append(btn("‹", () => go(addMonths(month, -1)), "ofs-mw-iconbtn", "The month before"),
      el("div", "ofs-mw-weektitle", new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(asDate(month))),
      btn("›", () => go(next), "ofs-mw-iconbtn", "The month after"));
    const out: HTMLElement[] = [nav];
    const data = this.daysOf(from, count);
    if (!this.loadingOr(data, out)) return out;
    const days = Array.from({ length: count }, (_, i) => addDays(from, i));
    const picked = this.picked && days.includes(this.picked) ? this.picked : today.startsWith(month.slice(0, 7)) ? today : month;
    const grid = el("div", "ofs-mw-month");
    for (const d of days.slice(0, 7)) grid.append(el("span", "ofs-mw-wdh", new Intl.DateTimeFormat(undefined, { weekday: "narrow", timeZone: "UTC" }).format(asDate(d))));
    for (const d of days) {
      const cell = this.dayCell(d, this.dayLoad(d, data.visits.filter((v) => localDate(v.start, z) === d), data.time), () => { this.picked = d; this.render(); },
        ` ofs-mw-mday${d.startsWith(month.slice(0, 7)) ? "" : " ofs-mw-outside"}${d === picked ? " ofs-mw-picked" : ""}`, false);
      cell.setAttribute("aria-pressed", String(d === picked));
      grid.append(cell);
    }
    out.push(grid, this.dayBlock(picked, data));
    return out;
  }

  /** A week: the strip of its days' load, and each day's visits and free time. */
  private weekView(head: HTMLElement): HTMLElement[] {
    const thisWeek = mondayOf(this.today());
    const week = this.week ?? thisWeek;
    const go = (w: DateKey | null) => { this.week = w; this.render(); };
    if (week !== thisWeek) head.append(btn("Today", () => go(null), "ofs-mw-btn ofs-mw-small", "Back to this week"));
    const nav = el("div", "ofs-mw-weeknav");
    nav.append(btn("‹", () => go(addDays(week, -7)), "ofs-mw-iconbtn", "The week before"),
      el("div", "ofs-mw-weektitle", `Week ${isoWeek(week)} · ${this.dateText(week).replace(/^\S+\s/, "")} – ${this.dateText(addDays(week, 6)).replace(/^\S+\s/, "")}`),
      btn("›", () => go(addDays(week, 7)), "ofs-mw-iconbtn", "The week after"));
    const out: HTMLElement[] = [nav];
    const data = this.daysOf(week, 7);
    if (!this.loadingOr(data, out)) return out;
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    const strip = el("div", "ofs-mw-strip");
    for (const d of days) {
      strip.append(this.dayCell(d, this.dayLoad(d, data.visits.filter((v) => localDate(v.start, this.me!.zone) === d), data.time),
        () => { this.root.querySelector(`[data-day="${d}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }, "", true));
    }
    out.push(strip, ...days.map((d) => this.dayBlock(d, data)));
    return out;
  }

  /** A day: its visits and, from now on, its free time of an hour or more, where a job can be booked. */
  private dayBlock(d: DateKey, data: Span): HTMLElement {
    const me = this.me!;
    const range = this.dayRange(d);
    const visits = data.visits.filter((v) => localDate(v.start, me.zone) === d);
    const l = this.dayLoad(d, visits, data.time);
    const block = el("section", `ofs-mw-day${d === this.today() ? " ofs-mw-today" : ""}`);
    block.dataset.day = d;
    const head = el("div", "ofs-mw-dayhead");
    const working = data.time ? clip(data.time.available, range) : [];
    const hours = working.length ? `${this.time(working[0].start)}–${this.time(working[working.length - 1].end)}` : "";
    head.append(el("h2", "ofs-mw-h2", `${this.dayText(d) === this.dateText(d) ? "" : `${this.dayText(d)} · `}${this.dateText(d)}`),
      el("span", "ofs-mw-muted", !l.working ? (visits.length ? "Not a working day" : "Not working") : l.past ? hours : `${hours}${l.free >= 1 ? ` · ${hoursText(l.free)} free` : " · full"}`));
    block.append(head);
    const gaps = l.past || !data.time ? [] : clip(data.time.free, { start: Math.max(range.start, ceilQuarter(this.now())), end: range.end }).filter((g) => g.end - g.start >= GAP_MINUTES * MINUTE);
    const items = [...visits.map((v) => ({ at: v.start, visit: v, gap: null as Interval | null })), ...gaps.map((g) => ({ at: g.start, visit: null as Visit | null, gap: g }))].sort((a, b) => a.at - b.at);
    if (!items.length) block.append(el("div", "ofs-mw-muted ofs-mw-none", l.working ? (l.past ? "No visits." : "Nothing booked.") : "—"));
    for (const item of items) {
      if (item.visit) {
        const v = item.visit;
        const row = el("div", "ofs-mw-agenda");
        row.addEventListener("click", () => this.open("ofs_bookableresourcebooking", v.id));
        const text = el("div", "ofs-mw-traytext");
        text.append(el("div", "ofs-mw-strong", v.workOrderName || v.name), el("div", "ofs-mw-muted", v.place?.account || v.place?.city || ""));
        row.append(this.when2(v.start, v.end), text, this.pill(v));
        block.append(row);
      } else if (item.gap) {
        const g = item.gap;
        const row = el("div", "ofs-mw-gap");
        row.append(this.when2(g.start, g.end), el("span", "ofs-mw-muted ofs-mw-nowrap", `Free · ${hoursText((g.end - g.start) / MINUTE)}`), el("span", "ofs-mw-spacer"));
        if (this.assignedJobs && this.jobs.length) {
          row.classList.add("ofs-mw-tap");
          row.addEventListener("click", () => this.openGap(g, d, data.visits));
          row.append(btn("Book a job", () => this.openGap(g, d, data.visits), "ofs-mw-btn ofs-mw-small ofs-mw-nowrap", "Book one of your jobs in this free time"));
        }
        block.append(row);
      }
    }
    return block;
  }

  // ---------- Sheets ----------

  private closeSheet(): void { this.sheet = null; }

  private showSheet(title: string, body: HTMLElement[], okText: string | null, ok: () => void, danger = false, cls = ""): void {
    const back = el("div", "ofs-mw-sheetback");
    const box = el("div", `ofs-mw-sheet${cls ? ` ${cls}` : ""}`);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", title);
    const buttons = el("div", "ofs-mw-actions");
    if (okText) buttons.append(btn(okText, ok, `ofs-mw-btn ${danger ? "ofs-mw-danger" : "ofs-mw-primary"}`));
    buttons.append(btn(okText ? "Cancel" : "Close", () => { this.closeSheet(); this.render(); }, "ofs-mw-btn"));
    box.append(el("h2", "ofs-mw-h2", title), ...body, buttons);
    back.append(box);
    back.addEventListener("click", (ev) => { if (ev.target === back) { this.closeSheet(); this.render(); } });
    this.sheet = back;
    this.render();
  }

  /** Start now on a visit: to now, keeping its length; warns when it then overlaps another visit. */
  private openStartNow(v: Visit): void {
    const leave = nearestQuarter(this.now());
    const at = this.arrival(leave, v.place?.location, v);
    const end = at + (v.end - v.start);
    const clash = this.visits.filter((o) => o.id !== v.id && o.start < end && o.end > at && this.fieldService(o.statusId) !== FIELD_SERVICE.Completed);
    const body: HTMLElement[] = [
      el("div", "ofs-mw-big", `${this.time(at)} – ${this.time(end)}`),
      el("div", "ofs-mw-muted", `Was ${this.when(v.start)}.${at > leave ? ` There ~${this.time(at)}; tap Arrived when you are.` : ""}`),
    ];
    if (clash.length) body.push(el("div", "ofs-mw-riskline", `Overlaps ${clash.map((o) => `${o.workOrderName || o.name} at ${this.time(o.start)}`).join(", ")}.`));
    this.showSheet(`Start ${v.workOrderName || v.name} now?`, body, "Start now", () => void this.startNow(v, at));
  }

  /** The Start Now Status is a step before In Progress (Traveling, by default). */
  private onTheWayStatus(): boolean {
    const start = this.startStatus();
    return !!start && start.id !== this.statusFor(FIELD_SERVICE.InProgress, "In Progress");
  }

  /** Start: from the nearest quarter hour, with −15 / +15 before it is saved; up to the end of the working day. */
  private openStart(j: Job): void {
    let leave = nearestQuarter(this.now());
    const label = el("div", "ofs-mw-big");
    const note = el("div", "ofs-mw-muted");
    let at = leave;
    const show = () => {
      at = this.arrival(leave, j.place?.location);
      const { end, rest } = this.cut(at, j.minutes, this.hours?.available ?? null);
      label.textContent = `${this.time(at)} – ${this.time(end)}`;
      note.textContent = [at > leave ? `Leave ${this.time(leave)}, there ~${this.time(at)}.` : "", rest ? `${hoursText(rest)} stays in Jobs.` : ""].filter(Boolean).join(" ");
    };
    show();
    const adjust = el("div", "ofs-mw-row ofs-mw-center");
    adjust.append(btn("−15", () => { leave -= QUARTER; show(); }, "ofs-mw-btn"), label, btn("+15", () => { leave += QUARTER; show(); }, "ofs-mw-btn"));
    this.showSheet(`Start ${j.workOrderName} now?`, [adjust, note], "Start now", () => void this.start(j, at));
  }

  /** Book: a day and time, the suggested order's time to begin with. */
  private openPlan(j: Job, p: PlannedJob | null): void {
    const zone = this.me!.zone;
    const suggested = nearestQuarter(p?.start ?? this.now() + 60 * MINUTE);
    const date = el("input", "ofs-mw-input");
    date.type = "date";
    date.value = localDate(suggested, zone);
    const time = el("input", "ofs-mw-input");
    time.type = "time";
    time.step = "900";
    time.value = localTime(suggested, zone);
    const field = (label: string, input: HTMLElement) => { const l = el("label", "ofs-mw-field", label); l.append(input); return l; };
    const info = el("div", "ofs-mw-jobhead");
    info.append(...this.jobInfo(j));
    this.showSheet("Book a time", [info, field("Day", date), field("Start", time), el("div", "ofs-mw-muted", "Up to the end of that working day.")], "Book", () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || !/^\d{2}:\d{2}$/.test(time.value)) { this.say("Pick a day and a time.", true); return; }
      const at = localToInstant(date.value, Number(time.value.slice(0, 2)) * 60 + Number(time.value.slice(3, 5)), zone);
      void this.planAt(j, at);
    });
  }

  /**
   * Free time in the Calendar: the jobs, each with the travel from where the technician will be and the time it
   * would take; those that don't fit are greyed. The start can be moved within the free time.
   */
  private openGap(gap: Interval, day: DateKey, visits: Visit[]): void {
    const before = [...visits].filter((v) => v.end <= gap.start && localDate(v.end, this.me!.zone) === day).pop();
    const from: Point | null | "none" = before ? before.place?.location ?? null : this.me!.home;
    let at = gap.start;
    const list = el("div", "ofs-mw-gaplist");
    const label = el("div", "ofs-mw-big");
    const draw = () => {
      label.textContent = this.time(at);
      const rows = this.orderedJobs().map(({ job }) => {
        const t = trip(from, job.place?.location ?? null, this.travel);
        const start = ceilQuarter(at + t.minutes * MINUTE);
        const end = start + job.minutes * MINUTE;
        const notYet = job.fromDate && job.fromDate > day;
        const fits = end <= gap.end && !notYet;
        const card = el("div", `ofs-mw-gapjob${fits ? "" : " ofs-mw-nofit"}`);
        // Due as seen from this day: booked here, is it in time?
        const due = !job.toDate ? { text: "No due date", risk: false }
          : job.toDate < day ? { text: `Due ${this.dayText(job.toDate)}: this is after that`, risk: true } : { text: `Due ${this.dayText(job.toDate)}`, risk: false };
        card.append(...this.jobInfo(job, due));
        const drive = this.travel.on && t.minutes > 0 ? `🚗 ~${t.minutes} min${t.km != null ? ` · ${Math.round(t.km)} km` : t.allowance ? " (location unknown)" : ""}` : "";
        const foot = el("div", "ofs-mw-row ofs-mw-bookrow");
        const when = el("div", "ofs-mw-traytext");
        if (fits) when.append(el("span", "ofs-mw-time", `${this.time(start)}–${this.time(end)}`));
        else when.append(el("span", "ofs-mw-muted", notYet ? `Not before ${this.dateText(job.fromDate!)}` : "Doesn't fit in this time"));
        if (drive) when.append(el("span", "ofs-mw-muted", drive));
        foot.append(when);
        if (fits) foot.append(btn("Book", () => void this.bookInGap(job, start), "ofs-mw-btn ofs-mw-primary", `Book it ${this.time(start)}–${this.time(end)}`));
        card.append(foot);
        return { card, fits };
      });
      list.replaceChildren(...rows.filter((r) => r.fits).map((r) => r.card), ...rows.filter((r) => !r.fits).map((r) => r.card));
    };
    draw();
    const adjust = el("div", "ofs-mw-row ofs-mw-center");
    adjust.append(btn("−15", () => { at = Math.max(gap.start, at - QUARTER); draw(); }, "ofs-mw-btn", "15 minutes earlier"), label,
      btn("+15", () => { at = Math.min(gap.end - QUARTER, at + QUARTER); draw(); }, "ofs-mw-btn", "15 minutes later"));
    this.showSheet(`Free ${this.dayText(day)} ${this.time(gap.start)}–${this.time(gap.end)}`,
      [list, el("div", "ofs-mw-muted", "Another time in this gap: from"), adjust], null, () => undefined, false, "ofs-mw-tall");
  }

  private openGiveBack(j: Job): void {
    this.showSheet(`Give back ${j.workOrderName}?`, [el("div", "", "It is no longer yours, and the office plans it again.")], "Give back", () => void this.giveBack(j), true);
  }

  // ---------- The list on a form, or for a user who isn't a resource ----------

  private renderList(): void {
    const ds = this.context.parameters.bookings;
    const root = this.root;
    root.replaceChildren();
    if (this.notResource && !this.onForm) root.append(el("div", "ofs-mw-message", "My work is for technicians: your user isn't a bookable resource. Here are the bookings in this list."));
    if (ds.loading) { root.append(el("div", "ofs-mw-empty", "Loading…")); return; }
    const cols = ds.columns.filter((c) => c.order >= 0).sort((a, b) => a.order - b.order).slice(0, 4);
    if (!ds.sortedRecordIds.length) { root.append(el("div", "ofs-mw-empty", "No bookings.")); return; }
    for (const id of ds.sortedRecordIds) {
      const record = ds.records[id];
      const card = el("div", "ofs-mw-card");
      card.addEventListener("click", () => ds.openDatasetItem(record.getNamedReference()));
      cols.forEach((c, i) => {
        const v = record.getFormattedValue(c.name);
        if (v) card.append(el("div", i === 0 ? "ofs-mw-strong" : "ofs-mw-muted", i === 0 ? v : `${c.displayName}: ${v}`));
      });
      root.append(card);
    }
    if (ds.paging.hasNextPage) root.append(btn("Show more", () => ds.paging.loadNextPage(), "ofs-mw-btn ofs-mw-more"));
  }
}
