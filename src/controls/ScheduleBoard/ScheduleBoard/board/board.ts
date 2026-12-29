// The schedule board's state and actions (BL15). The views draw from this state and call these
// actions; nothing here touches the page except through the host and the views.

import type { Host } from "./host";
import { BoardData, type CardView, type NamedId, type ViewInfo } from "./data";
import {
  addDays, dayNumber, ianaZone, localDate, localToInstant, mergeIntervals, offsetMinutes, resourceTime,
  type DateKey, type Interval, type ResourceData, type ResourceTime,
} from "../../../shared/availability";
import { DATAVERSE_TIME_ZONES } from "../../../shared/timezones";
import {
  bookedMinutes, daysFrom, dropMinutes, fittingSlots, hiddenGaps, isCanceled, isFullyBooked, noQuickFilters, preferredFirst, rangeOf, readSettings, savedViewFetch,
  searchDates, snap, UndoStack, wallClock, withAllCharacteristics, MINUTE,
  type BoardBooking, type BoardRequirement, type BoardResource, type BoardSettings, type BookingPlace, type BookingStatus, type Preference, type QuickFilters,
} from "../../../shared/board";
import { barChanges, crewBars, crewTime, daysOf, membersDuring, membersOn, memberTime, CREW_TYPE, type CrewBar, type Membership } from "../../../shared/crews";
/** Resource Type: Equipment and Facility (D03 choice values). */
const EQUIPMENT_TYPE = 583120003;
const FACILITY_TYPE = 583120005;
import { Flex, type AssignFit, type FlexRow } from "./flex";
import { atRisk, AT_RISK_DAYS } from "../../../shared/planning";

const SETTINGS_KEY = "ofs.scheduleBoard.settings";
const REFRESH_MS = 60000;
/** How long after a change the board reads the drives from Azure Maps (BL21.19). */
const DRIVES_MS = 8000;

export interface RowState {
  bookings: BoardBooking[];
  data: ResourceData | null;
  /** The row has data to draw. */
  loaded: boolean;
  /** The data is from before a refresh or a change: it stays on screen while the row reloads, so nothing flashes. */
  stale?: boolean;
  /** A crew's row: its members' bookings made for the crew, shown as bars (BL20.4). */
  crew?: boolean;
  /** D52: the resource's assigned jobs with the work they have left, and the travel in front of its visits. */
  flex?: FlexRow;
}
/** A row of the timeline: a resource, or a crew member shown under its expanded crew (BL20.4). */
export interface DisplayRow { resource: BoardResource; memberOf: string | null }
/**
 * Find availability (BL15.11). Starts from the requirement and can be changed: the dates, the duration,
 * characteristics (all of them), categories (any of them) and the resource type. Changes apply to the
 * search only, never to the requirement.
 */
export interface FindState {
  requirement: BoardRequirement;
  dates: { from: DateKey; to: DateKey } | null;
  minutes: number | null;
  characteristics: NamedId[];
  categories: string[];
  resourceType: number | null;
  freeIds: Set<string> | null;
  slots: Map<string, Interval[]>;
  charIds: Set<string> | null;
  /** BL18.7: the territory chip, and the resources in that territory. */
  territory: NamedId | null;
  territoryIds: Set<string> | null;
  /** BL19.2: the job's and the customer's preferred resources. */
  preferred: Map<string, Preference>;
  computing: boolean;
  /**
   * D52, BL21.2: Assign. The dates are the job's window and the minutes its work. Each candidate is planned with
   * the job added; the board shows them soonest done first. A changed window becomes the job's dates when assigned.
   */
  assign: { fits: Map<string, AssignFit>; restricted: Set<string> } | null;
}
export type FindChange = Partial<Pick<FindState, "dates" | "minutes" | "characteristics" | "categories" | "resourceType" | "territory">>;
/** Hide non-working hours: gaps shorter than this stay. */
export const HIDE_MIN_MINUTES = 240;
export interface Message { text: string; error: boolean }

export interface BoardViews {
  /** Redraws everything except what keeps its own state (scroll positions, search boxes). */
  render(): void;
  /** Redraws the timeline rows only. */
  renderRows(): void;
  showMessage(m: Message | null): void;
}

export class Board {
  readonly data: BoardData;
  /** Flexible planning (D52, BL21): plans, travel and the Assign dialog's choices. */
  readonly flex: Flex;
  settings: BoardSettings;
  zoneCode = 105;
  zone = "Europe/Paris";
  /** The user's own time zone from their Dataverse settings, which forms use for date and time values. */
  userZone = "Europe/Paris";
  firstDay: DateKey = "";
  statuses = new Map<string, BookingStatus>();
  timeZones: { code: number; name: string }[] = [];
  categories: NamedId[] = [];
  characteristics: NamedId[] = [];
  territories: NamedId[] = [];
  resourceTypes: { value: number; label: string }[] = [];
  resourceViews: ViewInfo[] = [];
  requirementViews: ViewInfo[] = [];
  card: CardView | null = null;
  quick: QuickFilters = noQuickFilters();
  resources: BoardResource[] = [];
  rows = new Map<string, RowState>();
  requirements: BoardRequirement[] = [];
  booked = new Map<string, number>();
  requirementSearch = "";
  selectedRequirementId: string | null = null;
  selectedBookings = new Set<string>();
  slot: { resourceId: string; start: number } | null = null;
  find: FindState | null = null;
  /** BL21.9: the requirement pane shows the jobs at risk instead of its view. */
  riskOnly = false;
  /** BL21.9: the jobs at risk: not fully booked, and due within two days or overdue, whoever has them. */
  dueSoon: BoardRequirement[] = [];
  /** BL21.7: the resource whose jobs the side pane lists, most urgent first. */
  jobsOf: string | null = null;
  /** BL20.4: crew memberships for the shown days, crew members outside the resource view, and the expanded crews. */
  crewMembers = new Map<string, Membership[]>();
  memberResources = new Map<string, BoardResource>();
  expandedCrews = new Set<string>();
  readonly undo = new UndoStack();
  loading = true;
  loadError: string | null = null;
  /** Set while something must not be disturbed by the automatic refresh, such as a drag or a dialog. */
  busy = 0;
  private views: BoardViews | null = null;
  private pendingCreates = new Set<string>();
  private rangeVersion = 0;
  private rowLoads = new Set<string>();
  private refreshTimer: number | undefined;
  private driveTimer: number | undefined;
  private rowTimer: number | undefined;
  /** Goes up whenever rows or their bookings change, so the hidden time is worked out again only then. */
  private dataVersion = 0;
  private hiddenMemo: { key: string; value: Interval[] | null } | null = null;

  /** The board, or the crew planner on its own page (BL20.8), as the page's View property says. */
  readonly mode: "board" | "crews";

  constructor(readonly host: Host) {
    this.mode = host.view === "crews" ? "crews" : "board";
    this.data = new BoardData(host);
    this.flex = new Flex(this.data, () => this.statuses);
    this.settings = readSettings(host.load(SETTINGS_KEY));
    // Usable dates before the first load, so the board can draw its frame at once.
    this.setZone(this.settings.timeZoneCode ?? this.browserZoneCode());
    this.firstDay = this.startOfRange(this.today());
  }

  attach(views: BoardViews): void { this.views = views; }

  // ---------- Start and refresh ----------

  async start(): Promise<void> {
    if (this.mode === "crews") return this.startPlanner();
    try {
      const [statuses, resourceViews, requirementViews, card, categories, characteristics, types, zones, userZone, territories] = await Promise.all([
        this.data.statuses(), this.data.views("ofs_bookableresource"), this.data.views("ofs_resourcerequirement"), this.data.cardView(),
        this.data.categories(), this.data.characteristics(), this.data.resourceTypes(), this.data.timeZones(), this.data.userTimeZone(), this.data.territories(),
        this.flex.start().catch(() => undefined),
      ]);
      Object.assign(this, { statuses, resourceViews, requirementViews, card, categories, characteristics, resourceTypes: types, timeZones: zones, territories });
      try { this.userZone = ianaZone(userZone ?? this.browserZoneCode()); } catch { this.userZone = Intl.DateTimeFormat().resolvedOptions().timeZone; }
      this.setZone(this.settings.timeZoneCode ?? userZone ?? this.browserZoneCode());
      this.settings.resourceViewId = this.pickView(resourceViews, this.settings.resourceViewId, "Active Bookable Resources")?.id ?? null;
      this.settings.requirementViewId = this.pickView(requirementViews, this.settings.requirementViewId, "Active Requirements")?.id ?? null;
      this.firstDay = this.startOfRange(this.today());
      await Promise.all([this.loadResources(), this.loadRequirements()]);
      this.loading = false;
    } catch (e) {
      this.loading = false;
      this.loadError = `The board couldn't load: ${(e as Error).message}`;
    }
    this.views?.render();
    this.refreshTimer = window.setInterval(() => { if (!this.busy && !document.hidden) void this.refresh(); }, REFRESH_MS);
  }

  /** BL20.8: the crew planner's page needs only the booking statuses, the booking card view and the time zone. */
  private async startPlanner(): Promise<void> {
    try {
      const [statuses, card, userZone] = await Promise.all([this.data.statuses(), this.data.cardView(), this.data.userTimeZone()]);
      Object.assign(this, { statuses, card });
      try { this.userZone = ianaZone(userZone ?? this.browserZoneCode()); } catch { this.userZone = Intl.DateTimeFormat().resolvedOptions().timeZone; }
      this.setZone(this.settings.timeZoneCode ?? userZone ?? this.browserZoneCode());
    } catch (e) {
      this.loadError = `The crew planner couldn't load: ${(e as Error).message}`;
    }
    this.loading = false;
    this.views?.render();
  }

  stop(): void {
    window.clearInterval(this.refreshTimer);
    window.clearTimeout(this.driveTimer);
    window.clearTimeout(this.rowTimer);
  }

  /** BL15.15: reloads the visible range: resources, bookings, availability and requirements. */
  async refresh(): Promise<void> {
    try {
      await Promise.all([this.loadResources(), this.loadRequirements()]);
      if (this.find) await this.computeFind();
    } catch (e) { this.say(`Couldn't refresh: ${(e as Error).message}`, true); }
    this.views?.render();
  }

  private browserZoneCode(): number {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const hit = Object.entries(DATAVERSE_TIME_ZONES).find(([, z]) => z === zone);
    return hit ? Number(hit[0]) : 85;
  }

  private pickView(views: ViewInfo[], remembered: string | null, preferred: string): ViewInfo | undefined {
    return views.find((v) => v.id === remembered) ?? views.find((v) => !v.personal && v.name === preferred) ?? views.find((v) => v.isDefault) ?? views[0];
  }

  private saveSettings(): void { this.host.save(SETTINGS_KEY, JSON.stringify(this.settings)); }

  // ---------- Dates and time zone (BL15.1, BL15.14) ----------

  today(): DateKey { return localDate(Date.now(), this.zone); }

  /** Hours: the first day itself. Days and Weeks: the start of its week, on the user's first day of the week. */
  startOfRange(date: DateKey): DateKey {
    if (this.settings.scale === "hours") return date;
    const wd = new Date(dayNumber(date) * 86400000).getUTCDay();
    return addDays(date, -((wd - this.host.firstDayOfWeek + 7) % 7));
  }

  days(): DateKey[] { return daysFrom(this.firstDay, this.settings.scale === "hours" ? this.settings.days : this.settings.weeks * 7); }
  range(): Interval { return rangeOf(this.days(), this.zone); }

  /** BL21.14: jobs can be assigned and opened for pickup (Field Service Settings). */
  assignedJobs(): boolean { return this.flex.assigned; }

  /** BL21.11: travel is shown when Calculate Travel is on and the board's Travel toggle too. */
  showTravel(): boolean { return this.flex.travel.on && this.settings.showTravel; }

  setShowTravel(on: boolean): void {
    this.settings.showTravel = on;
    this.saveSettings();
    this.rangeChanged();
  }

  setZone(code: number): void {
    try { this.zone = ianaZone(code); this.zoneCode = code; } catch { this.zone = "Europe/London"; this.zoneCode = 85; }
    this.settings.timeZoneCode = this.zoneCode;
  }

  changeTimeZone(code: number): void {
    const keep = this.firstDay;
    this.setZone(code);
    this.saveSettings();
    this.firstDay = keep;
    this.rangeChanged();
  }

  move(direction: -1 | 0 | 1): void {
    const step = this.settings.scale === "hours" ? this.settings.days : this.settings.weeks * 7;
    this.firstDay = direction === 0 ? this.startOfRange(this.today()) : addDays(this.firstDay, direction * step);
    this.rangeChanged();
  }

  goTo(date: DateKey): void { this.firstDay = this.startOfRange(date); this.rangeChanged(); }

  setScale(scale: "hours" | "days" | "weeks"): void {
    if (scale === this.settings.scale) return;
    // Today stays in view when it is shown now (Weeks to Hours opens today, not the week's first day).
    const anchor = this.days().includes(this.today()) ? this.today() : this.firstDay;
    this.settings.scale = scale;
    this.saveSettings();
    this.firstDay = this.startOfRange(anchor);
    this.rangeChanged();
  }

  setLength(n: number): void {
    if (this.settings.scale === "hours") this.settings.days = Math.min(14, Math.max(1, n));
    else this.settings.weeks = Math.min(12, Math.max(1, n));
    this.saveSettings();
    this.rangeChanged();
  }

  setZoom(pxPerHour: number): void {
    this.settings.pxPerHour = Math.min(240, Math.max(4, pxPerHour));
    this.saveSettings();
  }

  setToggle(name: "showCanceled" | "showFullyBooked", value: boolean): void {
    this.settings[name] = value;
    this.saveSettings();
    this.views?.render();
  }

  /** BL18.6: Also filter requirements, remembered on this browser. */
  async setFilterRequirements(on: boolean): Promise<void> {
    this.settings.filterRequirementsByTerritory = on;
    this.saveSettings();
    await this.reloadRequirements();
  }


  /** Choices kept in the browser that need no reload: the filter row, the requirement pane and the Book dialog's list. The views redraw themselves. */
  setLayout(patch: Partial<Pick<BoardSettings, "filtersOpen" | "paneShare" | "paneOpen" | "bookSort" | "bookOnlyOpen">>): void {
    Object.assign(this.settings, patch);
    this.saveSettings();
  }

  private rangeChanged(): void {
    this.rangeVersion++;
    this.dataVersion++;
    this.rows.clear();
    this.slot = null;
    this.riskOnly = false;
    this.views?.render();
    if (this.find?.minutes != null) void this.computeFind().then(() => this.views?.render());
  }

  // ---------- Resources and rows (BL15.2, BL15.3, BL15.12) ----------

  resourceView(): ViewInfo | undefined { return this.resourceViews.find((v) => v.id === this.settings.resourceViewId); }
  requirementView(): ViewInfo | undefined { return this.requirementViews.find((v) => v.id === this.settings.requirementViewId); }

  async setResourceView(id: string): Promise<void> {
    this.settings.resourceViewId = id;
    this.saveSettings();
    await this.reloadResources();
  }

  async setQuick(q: Partial<QuickFilters>): Promise<void> {
    this.quick = { ...this.quick, ...q };
    await this.reloadResources();
    // BL18.6: the requirement list follows the territories when Also filter requirements is on.
    if ("territories" in q && this.settings.filterRequirementsByTerritory) await this.reloadRequirements();
  }

  private async reloadResources(): Promise<void> {
    try {
      await this.loadResources();
      if (this.find) await this.computeFind();
    } catch (e) { this.say(`Couldn't load the resources: ${(e as Error).message}`, true); }
    this.views?.render();
  }

  private async loadResources(): Promise<void> {
    const view = this.resourceView();
    if (!view) { this.resources = []; return; }
    const version = this.rangeVersion;
    const resources = await this.data.resources(view, this.quick);
    // BL21.11: where each resource starts, for travel.
    const ids = resources.map((r) => r.id);
    const [categories] = await Promise.all([this.data.resourceCategories(ids), this.flex.ensurePlaces(ids).catch(() => undefined)]);
    for (const r of resources) {
      const list = categories.get(r.id) ?? [];
      r.categories = list.map((c) => c.name);
      r.categoryIds = list.map((c) => c.id);
    }
    this.resources = resources;
    if (version === this.rangeVersion) {
      // Keep what is on screen while the new rows load, then swap them in (BL15.15: no flash).
      for (const id of [...this.rows.keys()]) if (!resources.some((r) => r.id === id)) this.rows.delete(id);
      for (const row of this.rows.values()) row.stale = true;
    }
  }

  /** Resources after Find availability's filters (BL15.11), preferred ones first (BL19.3). */
  visibleResources(): BoardResource[] {
    const f = this.find;
    if (!f) return this.resources;
    if (f.assign) {
      // BL21.2: the people the chips leave who may have the job, soonest done first.
      const fits = f.assign.fits;
      return this.resources.filter((r) => fits.has(r.id) && this.passesChips(r, f)).sort((a, b) => Flex.rank(fits.get(a.id)!, fits.get(b.id)!));
    }
    return preferredFirst(this.resources.filter((r) => (!f.freeIds || f.freeIds.has(r.id)) && (!f.charIds || f.charIds.has(r.id))
      && (!f.categories.length || r.categoryIds.some((c) => f.categories.includes(c)))
      && (f.resourceType == null || r.type === f.resourceType)
      && (!f.territoryIds || f.territoryIds.has(r.id))), f.preferred);
  }

  /** Find availability's and Assign's chips: characteristics, categories, resource type and territory. */
  private passesChips(r: BoardResource, f: FindState): boolean {
    return (!f.charIds || f.charIds.has(r.id)) && (!f.categories.length || r.categoryIds.some((c) => f.categories.includes(c)))
      && (f.resourceType == null || r.type === f.resourceType) && (!f.territoryIds || f.territoryIds.has(r.id));
  }

  /** BL20.4: the timeline's rows: the visible resources, with an expanded crew's members under it. */
  displayRows(): DisplayRow[] {
    const out: DisplayRow[] = [];
    const days = this.days();
    for (const r of this.visibleResources()) {
      out.push({ resource: r, memberOf: null });
      if (!this.isCrew(r) || !this.expandedCrews.has(r.id)) continue;
      for (const m of membersDuring(this.crewMembers.get(r.id) ?? [], r.id, days)) {
        const member = this.resourceById(m.memberId);
        if (member) out.push({ resource: member, memberOf: r.id });
      }
    }
    return out;
  }

  isCrew(r: BoardResource | string | undefined): boolean {
    const res = typeof r === "string" ? this.resourceById(r) : r;
    return res?.type === CREW_TYPE;
  }

  /** BL21.2: a job is assigned to a person, who picks the time: not to a crew, equipment or a facility. */
  mayHaveJobs(r: BoardResource | string | undefined): boolean {
    const res = typeof r === "string" ? this.resourceById(r) : r;
    return !!res && res.type !== CREW_TYPE && res.type !== EQUIPMENT_TYPE && res.type !== FACILITY_TYPE;
  }

  /** A resource in the view, or a crew member loaded with its crew. */
  resourceById(id: string): BoardResource | undefined { return this.resources.find((r) => r.id === id) ?? this.memberResources.get(id); }

  /** The crew's time zone, whose calendar decides who is on it each day (BL20.2). */
  private crewZone(crewId: string): string {
    const code = this.resourceById(crewId)?.timeZoneCode;
    try { return code != null ? ianaZone(code) : this.zone; } catch { return this.zone; }
  }

  /** BL20.4: each shown day of a crew, with who is on it that day. */
  crewDays(crewId: string): { day: DateKey; start: number; end: number; members: Membership[] }[] {
    const zone = this.crewZone(crewId);
    const range = this.range();
    const list = this.crewMembers.get(crewId) ?? [];
    return daysOf(range, zone).map((day) => ({
      day, members: membersOn(list, crewId, day),
      start: Math.max(range.start, localToInstant(day, 0, zone)), end: Math.min(range.end, localToInstant(addDays(day, 1), 0, zone)),
    }));
  }

  toggleCrew(id: string): void {
    if (this.expandedCrews.has(id)) this.expandedCrews.delete(id); else this.expandedCrews.add(id);
    this.views?.render();
  }

  /** BL20.4: the crew's bars from its row's bookings (canceled ones only with the toggle). */
  barsOf(crewId: string): CrewBar<BoardBooking>[] {
    const row = this.rows.get(crewId);
    if (!row?.loaded) return [];
    return crewBars(this.settings.showCanceled ? row.bookings : this.liveBookings(row), crewId);
  }

  findBar(barId: string): CrewBar<BoardBooking> | null {
    const crewId = barId.split(":")[1];
    return this.barsOf(crewId).find((b) => b.id === barId) ?? null;
  }

  /** Asks for the rows on screen; loads the ones not loaded for this range, a little later and in one go. */
  needRows(ids: string[]): void {
    const missing = ids.filter((id) => { const row = this.rows.get(id); return (!row?.loaded || row.stale) && !this.rowLoads.has(id); });
    if (!missing.length) return;
    for (const id of missing) this.rowLoads.add(id);
    window.clearTimeout(this.rowTimer);
    this.rowTimer = window.setTimeout(() => void this.loadRows([...this.rowLoads]), 60);
  }

  private async loadRows(ids: string[]): Promise<void> {
    const version = this.rangeVersion;
    const range = this.range();
    const days = this.days();
    try {
      // BL20.4: a crew's row needs its members: their memberships, their own rows, and the bookings made for the crew.
      const crewIds = ids.filter((id) => this.isCrew(id));
      let memberIds: string[] = [];
      if (crewIds.length) {
        const memberships = await this.data.memberships(crewIds, days[0], days[days.length - 1]);
        for (const c of crewIds) this.crewMembers.set(c, memberships.filter((m) => m.crewId === c));
        memberIds = [...new Set(memberships.map((m) => m.memberId))];
        const unknown = memberIds.filter((id) => !this.resourceById(id));
        for (const r of unknown.length ? await this.data.resourcesByIds(unknown) : []) this.memberResources.set(r.id, r);
      }
      const people = [...new Set([...ids.filter((id) => !crewIds.includes(id)), ...memberIds])];
      const resources = people.map((id) => this.resourceById(id)).filter((r): r is BoardResource => !!r);
      const [bookings, crewBookings, availability] = await Promise.all([
        people.length ? this.data.bookings(this.card!, people, range) : Promise.resolve([] as BoardBooking[]),
        crewIds.length ? this.data.bookings(this.card!, crewIds, range, "ofs_crew") : Promise.resolve([] as BoardBooking[]),
        this.data.availability(resources.map((r) => ({ id: r.id, timeZoneCode: r.timeZoneCode })), range),
      ]);
      if (version !== this.rangeVersion) return; // the range changed meanwhile; the new range asks again
      const rows = new Map(people.map((id) => [id, { bookings: bookings.filter((b) => b.resourceId === id), data: availability.get(id) ?? null, loaded: true, stale: false } as RowState]));
      // D52: each person's plan, also with travel and assigned jobs off: it takes the time already past off their free
      // hours (BL21.7). With travel on it has the travel in front of visits, with assigned jobs on the jobs for the chip.
      try {
        await this.flex.planRows(resources.map((r) => ({ resource: r, data: rows.get(r.id)!.data, live: this.liveBookings(rows.get(r.id)!), set: (f: FlexRow) => { rows.get(r.id)!.flex = f; } })),
          range, this.zone, this.flex.assigned, this.card!, this.today());
      } catch (e) { this.say(`Couldn't work out the plans: ${(e as Error).message}`, true); }
      if (version !== this.rangeVersion) return;
      this.dataVersion++;
      for (const [id, row] of rows) this.rows.set(id, row);
      for (const id of crewIds) this.rows.set(id, { bookings: crewBookings.filter((b) => b.crewId === id), data: null, loaded: true, stale: false, crew: true });
    } catch (e) {
      this.say(`Couldn't load bookings: ${(e as Error).message}`, true);
    } finally {
      for (const id of ids) this.rowLoads.delete(id);
    }
    this.views?.renderRows();
  }

  liveBookings(row: RowState): BoardBooking[] {
    return row.bookings.filter((b) => !isCanceled(b.statusId ? this.statuses.get(b.statusId) : null));
  }

  /** The resource's time in the shown range, with its live bookings (BL13). Null without a usable time zone. */
  timeOf(resource: BoardResource, row: RowState): ResourceTime | null {
    if (row.crew) return this.crewTimeOf(resource);
    if (!row.data || resource.timeZoneCode == null) return null;
    try {
      return resourceTime({ ...row.data, timeZoneCode: resource.timeZoneCode, bookings: this.liveBookings(row) }, this.range());
    } catch { return null; }
  }

  /** BL20.4: a crew works when every member on it that day works, and is free when all of them are free. */
  private crewTimeOf(crew: BoardResource): ResourceTime | null {
    if (crew.timeZoneCode == null) return null;
    const memberships = this.crewMembers.get(crew.id) ?? [];
    const times = new Map<string, { available: Interval[]; free: Interval[] }>();
    for (const id of new Set(memberships.map((m) => m.memberId))) {
      const member = this.resourceById(id);
      const row = this.rows.get(id);
      const t = member && row?.loaded && !row.crew ? this.timeOf(member, row) : null;
      // BL20.7: a member with no work hours at all, such as equipment, counts as always available.
      if (t && row) times.set(id, memberTime(t, !!row.data?.assignments.length, this.range(), this.liveBookings(row)));
    }
    try {
      const t = crewTime(crew.id, memberships, times, this.range(), ianaZone(crew.timeZoneCode));
      return { working: t.available, closures: [], timeOff: [], available: t.available, free: t.free, overbooked: [] };
    } catch { return null; }
  }

  // ---------- Requirements (BL15.4) ----------

  async setRequirementView(id: string): Promise<void> {
    this.settings.requirementViewId = id;
    this.saveSettings();
    await this.reloadRequirements();
  }

  async setRequirementSearch(text: string): Promise<void> {
    this.requirementSearch = text;
    await this.reloadRequirements();
  }

  private async reloadRequirements(): Promise<void> {
    try { await this.loadRequirements(); } catch (e) { this.say(`Couldn't load the requirements: ${(e as Error).message}`, true); }
    this.views?.render();
  }

  private async loadRequirements(): Promise<void> {
    const view = this.requirementView();
    if (!view) { this.requirements = []; return; }
    // BL18.6: with Also filter requirements, only the territories chosen in the Territory filter.
    const territories = this.settings.filterRequirementsByTerritory ? this.quick.territories : [];
    const reqs = await this.data.requirements(view, this.requirementSearch, territories);
    const [bookings, due] = await Promise.all([this.data.requirementBookings(reqs.map((r) => r.id)),
      // BL21.9: jobs due within two days or overdue, whoever has them; those not fully booked are at risk.
      this.flex.assigned ? this.data.jobsDue(addDays(this.today(), AT_RISK_DAYS)).catch(() => [] as BoardRequirement[]) : Promise.resolve([] as BoardRequirement[])]);
    const dueBookings = due.length ? await this.data.requirementBookings(due.map((r) => r.id)).catch(() => []) : [];
    this.dueSoon = due.filter((r) => atRisk(r.toDate, this.today()) && !isFullyBooked(r.duration, bookedMinutes(r.id, dueBookings, this.statuses)));
    // The jobs at risk too: the assigned and pickup ones aren't in the view, and At risk lists them with their booked time.
    this.booked = new Map([...due.map((r) => [r.id, bookedMinutes(r.id, dueBookings, this.statuses)] as const), ...reqs.map((r) => [r.id, bookedMinutes(r.id, bookings, this.statuses)] as const)]);
    this.requirements = reqs;
    // A requirement found from a booking (Book another resource) can be outside the view, and stays selected.
    if (this.selectedRequirementId && !reqs.some((r) => r.id === this.selectedRequirementId) && this.find?.requirement.id !== this.selectedRequirementId) this.selectedRequirementId = null;
  }

  /** A requirement in the list, or the one Find availability is working on. */
  requirementById(id: string | null): BoardRequirement | undefined {
    if (!id) return undefined;
    return this.requirements.find((r) => r.id === id) ?? (this.find?.requirement.id === id ? this.find.requirement : undefined)
      ?? [...this.rows.values()].flatMap((row) => row.flex?.jobs ?? []).find((r) => r.id === id) ?? this.dueSoon.find((r) => r.id === id);
  }

  /** Minutes a new booking of this requirement gets: Find availability's duration while it searches for it, otherwise BL15.5. */
  bookingMinutes(req: BoardRequirement): number {
    if (this.find?.requirement.id === req.id && this.find.minutes != null) return this.find.minutes;
    if (!this.booked.has(req.id)) {
      // An assigned job from the jobs pane, or one at risk: the work it has left.
      for (const row of this.rows.values()) { const m = row.flex?.minutes.get(req.id); if (m != null) return Math.max(15, Math.round(m)); }
    }
    return dropMinutes(req.duration, this.booked.get(req.id) ?? 0);
  }

  /** What the Book dialog offers: every requirement in the view, fully booked ones too, and the one being searched for. */
  bookableRequirements(): BoardRequirement[] {
    const list = [...this.requirements];
    if (this.find && !list.some((r) => r.id === this.find!.requirement.id)) list.unshift(this.find.requirement);
    return list;
  }

  shownRequirements(): BoardRequirement[] {
    if (this.riskOnly) return this.atRisk();
    return this.settings.showFullyBooked ? this.requirements : this.requirements.filter((r) => !isFullyBooked(r.duration, this.booked.get(r.id) ?? 0));
  }

  // ---------- Flexible planning (D52, BL21) ----------

  /** BL21.9: the jobs at risk, the most overdue first. The same rule in every scale and filter. */
  atRisk(): BoardRequirement[] {
    return [...this.dueSoon].sort((a, b) => (a.toDate ?? "9999").localeCompare(b.toDate ?? "9999") || (a.workOrderName || a.name).localeCompare(b.workOrderName || b.name));
  }

  setRiskOnly(on: boolean): void { this.riskOnly = on; this.views?.render(); }

  /** BL21.7: the side pane with a resource's jobs, most urgent first; null closes it. */
  openJobs(resourceId: string | null): void { this.jobsOf = resourceId; this.views?.render(); }

  /**
   * BL21.2: gives a job to a technician, who picks the time (a drop on a name or a week, Assign or the menu);
   * null takes it off them. The job keeps its From Date and To Date (owner, 18 December 2026). A crew, or a
   * resource Restricted for the job's customer or work order (BL21.5), can't be given a job.
   */
  async assignTo(requirementId: string, resourceId: string | null): Promise<void> {
    if (resourceId && !this.flex.assigned) { this.say("Assigned jobs are off in Field Service Settings. Book the job at a time instead.", true); return; }
    const req = this.requirementById(requirementId) ?? (await this.data.requirement(requirementId).catch(() => null)) ?? undefined;
    if (!req) return;
    const job = req.workOrderName || req.name;
    if (resourceId && this.isCrew(resourceId)) { this.say("A job is assigned to one person. To send a crew, book it at a time.", true); return; }
    if (resourceId && !this.mayHaveJobs(resourceId)) { this.say(`A job is assigned to a person, who picks the time. To use ${this.resourceName(resourceId)}, book it at a time.`, true); return; }
    if (resourceId && req.assignedToId === resourceId) { this.say(`${job} is already assigned to ${this.resourceName(resourceId)}.`, false); return; }
    try {
      if (resourceId) {
        const restricted = await this.data.restricted(req.workOrderId ? [req.workOrderId] : [], req.accountId ? [req.accountId] : []);
        if (restricted.some((r) => r.resourceId === resourceId)) { this.say(`${this.resourceName(resourceId)} is Restricted for this customer or job, so ${job} can't be assigned to them.`, true); return; }
      }
      await this.data.assign(requirementId, resourceId);
      this.say(resourceId ? `Assigned ${job} to ${this.resourceName(resourceId)}. They pick the time.` : `${job} is no longer assigned.`, false);
    } catch (e) { this.say(`Couldn't assign: ${(e as Error).message}`, true); return; }
    await this.afterChange([resourceId, req.assignedToId].filter((x): x is string => !!x));
  }

  /** BL21.4: opens a job for pickup, which takes it off its technician, or closes it again. */
  async setPickup(requirementId: string, open: boolean): Promise<void> {
    const req = this.requirementById(requirementId);
    try {
      await this.data.setOpenForPickup(requirementId, open);
      this.say(open ? `${req?.workOrderName || req?.name || "The job"} is open for pickup.${req?.assignedToId ? ` It is no longer assigned to ${req.assignedToName || this.resourceName(req.assignedToId)}.` : ""}` : `${req?.workOrderName || req?.name || "The job"} is no longer open for pickup.`, false);
    } catch (e) { this.say(`Couldn't change pickup: ${(e as Error).message}`, true); return; }
    await this.afterChange(req?.assignedToId ? [req.assignedToId] : []);
  }

  /** The job's window: From Date and To Date. */
  async changeDates(requirementId: string, from: DateKey | null, to: DateKey | null): Promise<void> {
    const req = this.requirementById(requirementId);
    try {
      await this.data.setDates(requirementId, from, to);
      this.say(`Changed the dates of ${req?.workOrderName || req?.name || "the job"}.`, false);
    } catch (e) { this.say(`Couldn't change the dates: ${(e as Error).message}`, true); return; }
    await this.afterChange(req?.assignedToId ? [req.assignedToId] : []);
  }

  /**
   * BL21.2: Assign, the Find availability way. The board shows the job's window and the people the chips leave,
   * each planned with the job added, soonest done first; Assign on a row or a drop on a name gives it to them.
   */
  async startAssign(requirementId: string | null = this.selectedRequirementId): Promise<void> {
    if (!this.flex.assigned) { this.say("Assigned jobs are off in Field Service Settings.", true); return; }
    const req = this.requirementById(requirementId) ?? (requirementId ? (await this.data.requirement(requirementId).catch(() => null)) ?? undefined : undefined);
    if (!req) { this.say("Select a requirement first.", true); return; }
    const today = this.today();
    // The job's own window from today on; overdue, a week from today; no To Date, two weeks.
    const from = req.fromDate && dayNumber(req.fromDate) > dayNumber(today) ? req.fromDate : today;
    const to = req.toDate && dayNumber(req.toDate) >= dayNumber(from) ? req.toDate : addDays(from, req.toDate ? 6 : 13);
    this.selectedRequirementId = req.id;
    this.jobsOf = null;
    const minutes = this.booked.has(req.id) ? dropMinutes(req.duration, this.booked.get(req.id) ?? 0) : this.bookingMinutes(req);
    await this.findFor(req, { from, to }, minutes, true);
  }

  /** BL21.2: Assign on a row, or a drop on a name while Assign is open: the technician gets the job. */
  async assignFromFind(resourceId: string): Promise<void> {
    const f = this.find;
    if (!f?.assign || !f.dates) return;
    const id = f.requirement.id;
    this.find = null;
    await this.assignTo(id, resourceId);
  }

  selectRequirement(id: string | null): void {
    this.selectedRequirementId = id;
    this.views?.render();
  }

  // ---------- Booking actions (BL15.5–BL15.10) ----------

  /** BL15.5: drop a requirement on a resource and time. A second drop while the first saves is ignored (BL05.10). */
  async dropRequirement(requirementId: string, resourceId: string, start: number): Promise<void> {
    const req = this.requirementById(requirementId);
    if (!req) return;
    const begin = snap(start);
    await this.createFor(req, resourceId, begin, begin + this.bookingMinutes(req) * MINUTE);
  }

  /** BL15.16: book a requirement on a marked time and resource, from the Book dialog. */
  async bookRange(requirementId: string, resourceId: string, start: number, end: number): Promise<void> {
    const req = this.requirementById(requirementId);
    if (!req || end <= start) return;
    await this.createFor(req, resourceId, start, end);
  }

  private async createFor(req: BoardRequirement, resourceId: string, begin: number, end: number): Promise<void> {
    if (this.isCrew(resourceId)) { await this.bookCrew(req, resourceId, begin, end); return; }
    const requirementId = req.id;
    if (this.pendingCreates.has(requirementId)) return;
    const minutes = Math.round((end - begin) / MINUTE);
    this.pendingCreates.add(requirementId);
    // A placeholder shows where the booking goes while the save and its plugins run.
    const row = this.rows.get(resourceId);
    const placeholder: BoardBooking = { id: `pending:${requirementId}`, name: req.name, resourceId, requirementId, workOrderId: req.workOrderId, workOrderName: req.workOrderName,
      start: begin, end: begin + minutes * MINUTE, duration: minutes, statusId: null, priorityColor: req.priorityColor, crewId: null, fields: [{ label: "", value: `${req.workOrderName || req.name} · booking…` }] };
    if (row) { row.bookings.push(placeholder); this.dataVersion++; this.views?.renderRows(); }
    let done: string | null = null;
    try {
      await this.data.createBooking(requirementId, resourceId, begin, end);
      done = `Booked ${req.workOrderName || req.name} for ${this.resourceName(resourceId)}.`;
      this.say(done, false);
    } catch (e) {
      if (row) { row.bookings = row.bookings.filter((b) => b.id !== placeholder.id); this.dataVersion++; }
      this.views?.renderRows();
      this.say(`Couldn't book: ${(e as Error).message}`, true);
    } finally {
      this.pendingCreates.delete(requirementId);
    }
    const finding = this.findsFor(requirementId);
    await this.afterChange([resourceId], done ? requirementId : null);
    if (done && finding && !this.find) this.sayFindClosed(done, req);
  }

  /** BL20.3: booking a crew books each member on it that day, through Book Crew. */
  private async bookCrew(req: BoardRequirement, crewId: string, begin: number, end: number): Promise<void> {
    if (this.pendingCreates.has(req.id)) return;
    this.pendingCreates.add(req.id);
    const row = this.rows.get(crewId);
    const minutes = Math.round((end - begin) / MINUTE);
    const placeholder: BoardBooking = { id: `pending:${req.id}`, name: req.name, resourceId: crewId, requirementId: req.id, workOrderId: req.workOrderId, workOrderName: req.workOrderName,
      start: begin, end, duration: minutes, statusId: null, priorityColor: req.priorityColor, crewId, fields: [{ label: "", value: `${req.workOrderName || req.name} · booking the crew…` }] };
    if (row) { row.bookings.push(placeholder); this.dataVersion++; this.views?.renderRows(); }
    let done: string | null = null;
    try {
      const r = await this.data.bookCrew(req.id, crewId, begin, end);
      done = `Booked ${req.workOrderName || req.name} for ${this.resourceName(crewId)}: ${r.booked} ${r.booked === 1 ? "person" : "people"}.`;
      this.say(done, false);
    } catch (e) {
      if (row) { row.bookings = row.bookings.filter((b) => b.id !== placeholder.id); this.dataVersion++; }
      this.views?.renderRows();
      this.say(`Couldn't book the crew: ${(e as Error).message}`, true);
    } finally { this.pendingCreates.delete(req.id); }
    const finding = this.findsFor(req.id);
    await this.afterChange([crewId, ...this.memberIdsOf(crewId)], done ? req.id : null);
    if (done && finding && !this.find) this.sayFindClosed(done, req);
  }

  /** The members of a crew whose rows are loaded, so a change to the crew reloads them too. */
  private memberIdsOf(crewId: string): string[] { return [...new Set((this.crewMembers.get(crewId) ?? []).map((m) => m.memberId))]; }

  /**
   * BL20.5: dragging a crew bar, or its start or end, changes every booking in it by the same amount.
   * Dropping it on another crew's row is a hand-over, which the page confirms first (handOverCrewBar).
   */
  async moveCrewBar(barId: string, start: number, end: number): Promise<void> {
    const bar = this.findBar(barId);
    if (!bar) return;
    const before: BookingPlace[] = [];
    const failed: string[] = [];
    this.busy++;
    try {
      for (const c of barChanges(bar, start, end)) {
        const b = bar.bookings.find((x) => x.id === c.id)!;
        try { await this.data.moveBooking(c.id, c.start, c.end, b.resourceId); before.push({ id: b.id, start: b.start, end: b.end, resourceId: b.resourceId }); }
        catch (e) { failed.push(`${this.resourceName(b.resourceId)}: ${(e as Error).message}`); }
      }
    } finally { this.busy--; }
    this.undo.push(before);
    if (failed.length) this.say(`${failed.length} of ${bar.bookings.length} bookings couldn't be changed. ${failed.join(" · ")}`, true);
    await this.afterChange([bar.crewId, ...bar.bookings.map((b) => b.resourceId)]);
  }

  /** BL20.5: hands a crew's job over to another crew: books the other crew, then cancels this crew's bookings. */
  async handOverCrewBar(barId: string, toCrewId: string, start: number, end: number): Promise<void> {
    const bar = this.findBar(barId);
    const req = bar?.requirementId ? this.requirementById(bar.requirementId) ?? await this.data.requirement(bar.requirementId).catch(() => null) ?? undefined : undefined;
    if (!bar || !req) { this.say("The crew's job wasn't found.", true); return; }
    const canceled = [...this.statuses.values()].find((s) => isCanceled(s));
    try {
      const r = await this.data.bookCrew(req.id, toCrewId, start, end);
      for (const b of bar.bookings) if (canceled) await this.data.setStatus(b.id, canceled.id);
      this.say(`Handed ${req.workOrderName || req.name} over to ${this.resourceName(toCrewId)}: ${r.booked} booked, ${bar.bookings.length} canceled.`, false);
    } catch (e) { this.say(`Couldn't hand the job over: ${(e as Error).message}`, true); }
    await this.afterChange([bar.crewId, toCrewId, ...this.memberIdsOf(bar.crewId), ...this.memberIdsOf(toCrewId)]);
  }

  /** BL20.5: a status change or cancel on a crew bar changes every booking in it. */
  async setCrewBarStatus(barId: string, statusId: string): Promise<void> {
    const bar = this.findBar(barId);
    if (!bar) return;
    const failed: string[] = [];
    for (const b of bar.bookings) { try { await this.data.setStatus(b.id, statusId); } catch (e) { failed.push(`${this.resourceName(b.resourceId)}: ${(e as Error).message}`); } }
    this.say(failed.length ? `${failed.length} booking(s) couldn't change status. ${failed.join(" · ")}` : `The crew's job is now ${this.statuses.get(statusId)?.name ?? "changed"}.`, failed.length > 0);
    await this.afterChange([bar.crewId, ...bar.bookings.map((b) => b.resourceId)]);
  }

  /**
   * BL20.5: deleting a crew's job deletes every booking in its bar, after the dispatcher has confirmed. There
   * is no record for the bar itself, so it goes with them. As for one booking (BL15.8), security decides who
   * may, and a booking that time entries point to stays: the board lists those, to be canceled instead.
   */
  async deleteCrewBar(barId: string): Promise<void> {
    const bar = this.findBar(barId);
    if (!bar) return;
    const name = bar.bookings[0].workOrderName || bar.bookings[0].name || "the crew's job";
    const failed: string[] = [];
    let deleted = 0;
    this.busy++;
    try {
      for (const b of bar.bookings) {
        try { await this.data.deleteBooking(b.id); deleted++; this.selectedBookings.delete(b.id); }
        catch (e) {
          const message = (e as Error).message || "";
          const why = /privilege|permission|access/i.test(message) ? "you don't have permission to delete bookings"
            : /associated|reference|restrict|child/i.test(message) ? "time entries or other records belong to it" : message;
          failed.push(`${this.resourceName(b.resourceId)}: ${why}`);
        }
      }
    } finally { this.busy--; }
    if (!failed.length) this.say(`Deleted ${name} for ${this.resourceName(bar.crewId)}: ${deleted} booking${deleted === 1 ? "" : "s"}.`, false);
    else this.say(`Deleted ${deleted} of ${bar.bookings.length} bookings of ${name}. Cancel the rest instead. ${failed.join(" · ")}`, true);
    await this.afterChange([bar.crewId, ...bar.bookings.map((b) => b.resourceId)]);
  }

  /** BL20.5 Update members: books the people now on the crew who have no booking in the bar, and cancels those no longer on it. */
  async updateCrewMembers(barId: string): Promise<void> {
    const bar = this.findBar(barId);
    if (!bar?.requirementId) return;
    try {
      const r = await this.data.bookCrew(bar.requirementId, bar.crewId, bar.start, bar.end, true);
      this.say(r.booked || r.canceled ? `Updated the crew's job: ${r.booked} booked, ${r.canceled} canceled.` : "The crew's job already matches its members.", false);
    } catch (e) { this.say(`Couldn't update the members: ${(e as Error).message}`, true); }
    await this.afterChange([bar.crewId, ...this.memberIdsOf(bar.crewId), ...bar.bookings.map((b) => b.resourceId)]);
  }

  /** BL15.6: move, reassign or resize one booking. It moves on screen at once and springs back if the save fails (BL05.9). */
  async moveBooking(id: string, start: number, end: number, resourceId: string, record = true): Promise<boolean> {
    const found = this.findBooking(id);
    if (!found) return false;
    // BL20.3: a crew is booked only through its row; one person's booking can't go onto a crew.
    if (this.isCrew(resourceId) && found.booking.resourceId !== resourceId) {
      this.say(`${this.resourceName(resourceId)} is a crew: book it by dropping the requirement on its row. Move the booking to a person instead.`, true);
      this.views?.renderRows();
      return false;
    }
    const { booking, row } = found;
    const before: BookingPlace = { id, start: booking.start, end: booking.end, resourceId: booking.resourceId };
    if (before.start === start && before.end === end && before.resourceId === resourceId) return true;
    this.placeLocally(booking, row, start, end, resourceId);
    try {
      await this.data.moveBooking(id, start, end, resourceId);
      if (record) this.undo.push([before]);
      await this.afterChange([before.resourceId, resourceId]);
      return true;
    } catch (e) {
      this.placeLocally(booking, this.rows.get(resourceId) ?? row, before.start, before.end, before.resourceId);
      this.views?.renderRows();
      this.say(`Couldn't move ${booking.workOrderName || booking.name}: ${(e as Error).message}`, true);
      return false;
    }
  }

  /** BL15.7: move several bookings by an offset or to another resource, one by one; failures are listed. */
  async moveSelected(offsetMinutes: number, resourceId: string | null): Promise<void> {
    const before: BookingPlace[] = [];
    const failed: string[] = [];
    const touched = new Set<string>();
    this.busy++;
    try {
      for (const id of [...this.selectedBookings]) {
        const found = this.findBooking(id);
        if (!found) continue;
        const b = found.booking;
        const place: BookingPlace = { id, start: b.start, end: b.end, resourceId: b.resourceId };
        const target = resourceId ?? b.resourceId;
        if (this.isCrew(target) && target !== b.resourceId) { failed.push(`${b.workOrderName || b.name}: a crew can't take one person's booking`); continue; }
        try {
          await this.data.moveBooking(id, b.start + offsetMinutes * MINUTE, b.end + offsetMinutes * MINUTE, target);
          before.push(place);
          touched.add(place.resourceId).add(target);
        } catch (e) {
          failed.push(`${b.workOrderName || b.name}: ${(e as Error).message}`);
        }
      }
    } finally { this.busy--; }
    this.undo.push(before);
    const total = before.length + failed.length;
    if (failed.length) this.say(`${failed.length} of ${total} bookings couldn't be moved. ${failed.join(" · ")}`, true);
    else this.say(`Moved ${before.length} booking${before.length === 1 ? "" : "s"}.`, false);
    await this.afterChange([...touched]);
  }

  /** BL15.8: change status, or cancel by picking a canceled status (BL05.6). */
  async setStatus(id: string, statusId: string): Promise<void> {
    const found = this.findBooking(id);
    try {
      await this.data.setStatus(id, statusId);
      this.say(`${found?.booking.workOrderName || "Booking"} is now ${this.statuses.get(statusId)?.name ?? "changed"}.`, false);
    } catch (e) { this.say(`Couldn't change the status: ${(e as Error).message}`, true); }
    await this.afterChange(found ? [found.booking.resourceId] : []);
  }

  /**
   * BL15.8: delete a booking, after the dispatcher has confirmed. Security decides who may (the
   * Administrator role has delete rights on bookings); a booking that time entries or other records
   * point to can't be deleted, and is canceled instead.
   */
  async deleteBooking(id: string): Promise<void> {
    const found = this.findBooking(id);
    const name = found?.booking.workOrderName || found?.booking.name || "the booking";
    try {
      await this.data.deleteBooking(id);
      this.selectedBookings.delete(id);
      if (found) { found.row.bookings = found.row.bookings.filter((b) => b.id !== id); this.dataVersion++; this.views?.renderRows(); }
      this.say(`Deleted the booking of ${name}.`, false);
    } catch (e) {
      const message = (e as Error).message || "";
      if (/privilege|permission|access/i.test(message)) this.say(`You don't have permission to delete bookings. Cancel it instead, by picking a canceled status.`, true);
      else if (/associated|reference|restrict|child/i.test(message)) this.say(`${name} can't be deleted because other records, such as time entries, belong to it. Cancel it instead. (${message})`, true);
      else this.say(`Couldn't delete ${name}: ${message}`, true);
    }
    await this.afterChange(found ? [found.booking.resourceId] : []);
  }

  /** BL15.10: put back the last move, reassignment or resize made on this board. */
  async undoLast(): Promise<void> {
    const places = this.undo.pop();
    if (!places) return;
    const failed: string[] = [];
    const touched = new Set<string>();
    for (const p of places) {
      const now = this.findBooking(p.id)?.booking;
      try {
        await this.data.moveBooking(p.id, p.start, p.end, p.resourceId);
        touched.add(p.resourceId);
        if (now) touched.add(now.resourceId);
      } catch (e) { failed.push((e as Error).message); }
    }
    this.say(failed.length ? `Undo couldn't put back ${failed.length} booking(s): ${failed.join(" · ")}` : "Undone.", failed.length > 0);
    await this.afterChange([...touched]);
  }

  /** BL15.9: the standard quick create form, filled with the selected requirement, resource and slot. */
  async book(): Promise<void> {
    const req = this.requirementById(this.selectedRequirementId);
    // BL20.3: a crew is booked through Book Crew, never as one booking on the form.
    if (this.slot && this.isCrew(this.slot.resourceId)) {
      if (!req) { this.say("Select a requirement first, then Book books the crew.", true); return; }
      await this.bookCrew(req, this.slot.resourceId, this.slot.start, this.slot.start + this.bookingMinutes(req) * MINUTE);
      return;
    }
    const values: Record<string, unknown> = {};
    if (req) values.ofs_resourcerequirement = [{ id: req.id, name: req.name || req.workOrderName, entityType: "ofs_resourcerequirement" }];
    if (this.slot) {
      const res = this.resources.find((r) => r.id === this.slot!.resourceId);
      if (res) values.ofs_resource = [{ id: res.id, name: res.name, entityType: "ofs_bookableresource" }];
      const minutes = req ? this.bookingMinutes(req) : 60;
      values.ofs_starttime = wallClock(this.slot.start, this.userZone);
      values.ofs_endtime = wallClock(this.slot.start + minutes * MINUTE, this.userZone);
    }
    this.busy++;
    try {
      const id = await this.host.openQuickCreate("ofs_bookableresourcebooking", values);
      if (id) { this.say("Booked.", false); await this.afterChange(this.slot ? [this.slot.resourceId] : []); }
    } catch (e) {
      this.say(`Couldn't open the booking form: ${(e as Error).message}`, true);
    } finally { this.busy--; }
  }

  /** BL15.13: saves the resource view's filters plus the quick filters as a personal view. */
  async saveAsView(name: string): Promise<void> {
    const view = this.resourceView();
    if (!view) return;
    try {
      const id = await this.data.saveView(name, savedViewFetch(view.fetchXml, this.quick), view.layoutXml);
      this.resourceViews = await this.data.views("ofs_bookableresource");
      this.settings.resourceViewId = id;
      this.quick = noQuickFilters();
      this.saveSettings();
      await this.loadResources();
      this.say(`Saved the view "${name}". Share it with Manage and share views.`, false);
    } catch (e) { this.say(`Couldn't save the view: ${(e as Error).message}`, true); }
    this.views?.render();
  }

  /** `bookedFor`: the requirement a new booking was made for, so Find availability can follow what is left of it (BL15.11). */
  private async afterChange(resourceIds: string[], bookedFor: string | null = null): Promise<void> {
    // BL15.15: reload what the change touched, then everything else in the background.
    // BL20.4: a change to a person's booking can change their crews' rows too.
    const crews = this.resources.filter((r) => this.isCrew(r) && (this.crewMembers.get(r.id) ?? []).some((m) => resourceIds.includes(m.memberId))).map((r) => r.id);
    const ids = [...new Set([...resourceIds, ...crews])];
    for (const id of ids) { const row = this.rows.get(id); if (row) row.stale = true; }
    try {
      await this.loadRequirements();
      await this.loadRows(ids.filter((id) => this.resourceById(id)));
      if (bookedFor) await this.followFind(bookedFor);
      if (this.find) await this.computeFind();
    } catch (e) { this.say(`Couldn't refresh: ${(e as Error).message}`, true); }
    this.views?.render();
    // BL21.19: the drives from Azure Maps are saved in the background, a few seconds later.
    if (this.showTravel() && this.flex.travel.routes) {
      window.clearTimeout(this.driveTimer);
      this.driveTimer = window.setTimeout(() => { if (!this.busy) void this.refresh(); }, DRIVES_MS);
    }
  }

  /**
   * BL15.11: after a booking of the requirement Find availability searches for, Find closes once nothing is
   * left to book, so it can't be booked twice by mistake; otherwise its Duration becomes the time still left.
   */
  private findsFor(requirementId: string): boolean { return !!this.find && !this.find.assign && this.find.requirement.id === requirementId; }

  private async followFind(requirementId: string): Promise<void> {
    const f = this.find;
    if (!f || !this.findsFor(requirementId)) return;
    const booked = this.booked.get(requirementId)
      ?? bookedMinutes(requirementId, await this.data.requirementBookings([requirementId]), this.statuses);
    if (isFullyBooked(f.requirement.duration, booked)) { this.find = null; return; }
    f.minutes = dropMinutes(f.requirement.duration, booked);
  }

  private sayFindClosed(done: string, req: BoardRequirement): void {
    this.say(`${done} ${req.workOrderName || req.name} is fully booked, so Find availability has closed.`, false);
  }

  private placeLocally(b: BoardBooking, from: RowState, start: number, end: number, resourceId: string): void {
    this.dataVersion++;
    b.start = start; b.end = end;
    b.duration = Math.round((end - start) / MINUTE);
    if (b.resourceId !== resourceId) {
      from.bookings = from.bookings.filter((x) => x.id !== b.id);
      b.resourceId = resourceId;
      const to = this.rows.get(resourceId);
      if (to) to.bookings.push(b);
    }
    this.views?.renderRows();
  }

  findBooking(id: string): { booking: BoardBooking; row: RowState } | null {
    for (const row of this.rows.values()) { const booking = row.bookings.find((b) => b.id === id); if (booking) return { booking, row }; }
    return null;
  }

  resourceName(id: string): string { return this.resourceById(id)?.name ?? "the resource"; }

  toggleBooking(id: string): void {
    if (this.selectedBookings.has(id)) this.selectedBookings.delete(id); else this.selectedBookings.add(id);
    this.views?.render();
  }

  clearSelection(): void { this.selectedBookings.clear(); this.views?.render(); }

  /** A click on an empty spot picks a resource and time for Book (BL15.9) and ends any booking selection. */
  selectSlot(resourceId: string, start: number): void {
    this.slot = { resourceId, start };
    this.selectedBookings.clear();
    this.views?.render();
  }

  // ---------- Find availability (BL15.11) ----------

  /** BL15.11: Find availability for the selected requirement, starting from its own dates, duration and characteristics. */
  async findAvailability(): Promise<void> {
    const req = this.requirementById(this.selectedRequirementId);
    if (!req) { this.say("Select a requirement first.", true); return; }
    await this.findFor(req, searchDates(req, this.today()), dropMinutes(req.duration, this.booked.get(req.id) ?? 0));
  }

  /**
   * BL15.8: Book another resource for a booking's requirement. Find availability starts on the booking's day,
   * looking for free time as long as the booking, and the dispatcher marks or clicks a free slot to book it.
   */
  async bookAnotherResource(bookingId: string): Promise<void> {
    const b = this.findBooking(bookingId)?.booking;
    if (!b?.requirementId) { this.say("This booking has no requirement to book again.", true); return; }
    let req = this.requirementById(b.requirementId);
    try { req ??= (await this.data.requirement(b.requirementId)) ?? undefined; } catch (e) { this.say(`Couldn't load the requirement: ${(e as Error).message}`, true); return; }
    if (!req) { this.say("The booking's requirement wasn't found.", true); return; }
    const day = localDate(b.start, this.zone);
    this.selectedRequirementId = req.id;
    await this.findFor(req, { from: day, to: day }, Math.max(15, Math.round((b.end - b.start) / MINUTE)));
  }

  private async findFor(req: BoardRequirement, dates: { from: DateKey; to: DateKey }, minutes: number, assign = false): Promise<void> {
    const [chars, preferred] = await Promise.all([
      this.data.requirementCharacteristics(req.id).catch(() => [] as NamedId[]),
      this.data.preferences(req.workOrderId, req.accountId).catch(() => new Map<string, Preference>()),
    ]);
    const territory = req.territoryId ? { id: req.territoryId, name: req.territoryName } : null;
    this.find = { requirement: req, dates, minutes, characteristics: chars, categories: [], resourceType: null, freeIds: null, slots: new Map(), charIds: null,
      territory, territoryIds: null, preferred, computing: true, assign: assign ? { fits: new Map(), restricted: new Set() } : null };
    this.showDates(dates, assign);
    this.views?.render();
    await this.computeFind();
    this.views?.render();
  }

  /** Shows a date range: the Hours scale for up to 14 days (Assign: 2 days), otherwise the Days scale. */
  private showDates(dates: { from: DateKey; to: DateKey }, assign = false): void {
    const span = dayNumber(dates.to) - dayNumber(dates.from) + 1;
    if (span <= (assign ? 2 : 14)) { this.settings.scale = "hours"; this.settings.days = span; } else { this.settings.scale = "days"; this.settings.weeks = Math.min(12, Math.ceil((span + 6) / 7)); }
    this.saveSettings();
    this.firstDay = this.startOfRange(dates.from);
    this.rangeVersion++;
    this.dataVersion++;
    this.rows.clear();
    this.slot = null;
  }

  /** BL15.11: changes one of Find availability's filters; the board searches again where needed. */
  async changeFind(change: FindChange): Promise<void> {
    const f = this.find;
    if (!f) return;
    if (f.assign && (("dates" in change && !change.dates) || ("minutes" in change && change.minutes == null))) return; // Assign always has a window and work
    Object.assign(f, change);
    if ("minutes" in change && change.minutes == null) { f.freeIds = null; f.slots = new Map(); }
    if ("characteristics" in change && !f.characteristics.length) f.charIds = null;
    if ("territory" in change && !f.territory) f.territoryIds = null;
    if (change.dates) this.showDates(change.dates, !!f.assign);
    const search = "dates" in change || "minutes" in change || "characteristics" in change || "territory" in change || (!!f.assign && ("categories" in change || "resourceType" in change));
    if (search) f.computing = true;
    this.views?.render();
    if (search) { await this.computeFind(); this.views?.render(); }
  }

  clearFind(): void { this.find = null; this.views?.render(); }

  /** Works out the free-time and characteristics chips for every resource in the view. */
  private async computeFind(): Promise<void> {
    const f = this.find;
    if (!f) return;
    f.computing = true;
    try {
      if (f.characteristics.length) {
        const have = await this.data.resourceCharacteristics(this.resources.map((r) => r.id));
        f.charIds = withAllCharacteristics(f.characteristics.map((c) => c.id), have);
      } else f.charIds = null;
      // BL18.7: the territory chip keeps the resources in that territory, crews by their own rows.
      f.territoryIds = f.territory ? await this.data.resourcesInTerritory(f.territory.id) : null;
      if (f.assign) {
        // BL21.2: everyone the chips leave, but crews, planned with the job added.
        f.freeIds = null;
        f.slots = new Map();
        const candidates = this.resources.filter((r) => this.mayHaveJobs(r) && this.passesChips(r, f));
        const result = await this.flex.assignFits(f.requirement, f.minutes ?? 60, f.dates ?? { from: this.today(), to: addDays(this.today(), 13) }, candidates, this.card!, this.zone, this.today(), new Set(f.preferred.keys()));
        if (this.find === f) Object.assign(f.assign, result);
        return;
      }
      if (f.minutes != null) {
        const shown = f.dates ? rangeOf(daysFrom(f.dates.from, dayNumber(f.dates.to) - dayNumber(f.dates.from) + 1), this.zone) : this.range();
        // Free time that has already passed can't be booked, so the search starts now at the earliest.
        const range = { start: Math.max(shown.start, snap(Date.now() + 7 * MINUTE)), end: shown.end };
        // Every resource in the view, so each filter can be changed on its own (BL15.11).
        const candidates = this.resources;
        if (range.end <= range.start) { f.freeIds = new Set(); f.slots = new Map(); return; }
        // BL20.7: a crew is free when every member on it that day is free, so its members are searched too.
        const crews = candidates.filter((r) => this.isCrew(r));
        const memberships = crews.length ? await this.data.memberships(crews.map((r) => r.id), localDate(range.start, this.zone), localDate(range.end - 1, this.zone)) : [];
        const unknown = [...new Set(memberships.map((m) => m.memberId))].filter((id) => !this.resourceById(id));
        for (const r of unknown.length ? await this.data.resourcesByIds(unknown) : []) this.memberResources.set(r.id, r);
        const people = [...candidates.filter((r) => !this.isCrew(r)), ...[...new Set(memberships.map((m) => m.memberId))].map((id) => this.resourceById(id)).filter((r): r is BoardResource => !!r && !candidates.includes(r))];
        const [bookings, availability] = await Promise.all([
          people.length ? this.data.bookings(this.card!, people.map((r) => r.id), range) : Promise.resolve([]),
          this.data.availability(people.map((r) => ({ id: r.id, timeZoneCode: r.timeZoneCode })), range),
        ]);
        const free = new Set<string>();
        const slots = new Map<string, Interval[]>();
        const times = new Map<string, { available: Interval[]; free: Interval[] }>();
        for (const r of people) {
          const data = availability.get(r.id);
          if (!data || r.timeZoneCode == null) continue;
          const live = bookings.filter((b) => b.resourceId === r.id && !isCanceled(b.statusId ? this.statuses.get(b.statusId) : null));
          try {
            const time = resourceTime({ ...data, timeZoneCode: r.timeZoneCode, bookings: live }, range);
            times.set(r.id, memberTime(time, data.assignments.length > 0, range, live));
            if (!candidates.includes(r)) continue; // a crew member outside the view: only for the crew's free time
            const fit = fittingSlots(time, f.minutes);
            if (fit.length) { free.add(r.id); slots.set(r.id, mergeIntervals(fit)); }
          } catch { /* a resource with an unknown time zone has no free time */ }
        }
        for (const c of crews) {
          if (c.timeZoneCode == null) continue;
          try {
            const t = crewTime(c.id, memberships, times, range, ianaZone(c.timeZoneCode));
            const fit = t.free.filter((i) => (i.end - i.start) / MINUTE >= f.minutes!);
            if (fit.length) { free.add(c.id); slots.set(c.id, fit); }
          } catch { /* no time zone, no free time */ }
        }
        f.freeIds = free;
        f.slots = slots;
      }
    } catch (e) {
      this.say(`Couldn't find availability: ${(e as Error).message}`, true);
    } finally { f.computing = false; }
  }

  // ---------- Hide non-working hours (BL15.17) ----------

  setHideNonWorking(on: boolean): void {
    this.settings.hideNonWorking = on;
    this.saveSettings();
    this.views?.render();
  }

  /**
   * The time to leave out: stretches of 4 hours or more when none of the shown resources works and none
   * has a booking. Null while their rows are still loading (everything shows meanwhile); empty when off.
   */
  hiddenTime(): Interval[] | null {
    if (!this.settings.hideNonWorking || this.settings.scale === "weeks") return [];
    const shown = this.visibleResources();
    if (!shown.length) return [];
    const key = `${this.dataVersion}|${this.zoneCode}|${this.settings.showCanceled}|${shown.map((r) => r.id).join()}`;
    if (this.hiddenMemo?.key === key) return this.hiddenMemo.value;
    const value = this.workOutHidden(shown);
    this.hiddenMemo = { key, value };
    return value;
  }

  private workOutHidden(shown: BoardResource[]): Interval[] | null {
    const busy: Interval[] = [];
    for (const r of shown) {
      const row = this.rows.get(r.id);
      if (!row?.loaded) return null;
      const time = this.timeOf(r, row);
      if (time) busy.push(...time.available);
      busy.push(...(this.settings.showCanceled ? row.bookings : this.liveBookings(row)));
    }
    return hiddenGaps(this.range(), busy, HIDE_MIN_MINUTES);
  }

  /** The days the Days scale shows: all of them, or with Hide non-working hours only days someone works or has a booking. */
  shownDays(hidden: Interval[] | null = this.hiddenTime()): DateKey[] {
    const days = this.days();
    if (!hidden?.length) return days;
    const shown = days.filter((d) => {
      const start = this.at(d, 0), end = this.at(addDays(d, 1), 0);
      return !hidden.some((h) => h.start <= start && h.end >= end);
    });
    return shown.length ? shown : days;
  }

  // ---------- Messages ----------

  say(text: string, error: boolean): void { this.views?.showMessage({ text, error }); }

  /** The wall-clock minutes of a moment on the board's clock (07:30 is 450), also on clock-change days. */
  minutesOfDay(instant: number): number {
    const wall = instant + offsetMinutes(instant, this.zone) * MINUTE;
    return Math.round((((wall % 86400000) + 86400000) % 86400000) / MINUTE);
  }

  /** A wall-clock time on a date on the board's clock. */
  at(date: DateKey, minutes: number): number { return localToInstant(date, minutes, this.zone); }
}
