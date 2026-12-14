// Open Field Service · resource work hours calendar (D03, BL13).
// A read-only control on the resource form's Work Hours tab, bound to the resource's Time Zone.
// It shows one month at a time, from the 1st, in the resource's local time: which template applies,
// working blocks, closures, time off and hours per week. Each kind of day has its own colour, with
// a legend. It uses the shared availability code, so it agrees with the work hours editor and the
// schedule board (D04).

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { addDays, dayNumber, ianaZone, localDate, localToInstant, resourceTime, weekday, type DateKey, type Template } from "../../shared/availability";
import { dayCell, isoWeek, monthStart, monthWeeks, templateText, type CalendarData, type DayCell } from "../../shared/calendar";

const PREFIX = 583120000; // Time of Day choice: value = prefix + minutes after midnight (D03)
const DAY_MS = 86400000;
const GRIDS = ["ofs_workhourassignment", "ofs_timeoffrequest"];

const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const longDateFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const hoursText = (minutes: number) => String(Math.round(minutes / 6) / 10);
const asDate = (d: DateKey) => new Date(dayNumber(d) * DAY_MS);
const dateLabel = (d: DateKey) => dateFormat.format(asDate(d));

/** The tooltip of a day: its date, the full text, template and cycle day, and what took time from it. */
function cellTitle(c: DayCell): string {
  const long = longDateFormat.format(asDate(c.date));
  if (!c.template) return `${long}\nNo work hour assignment, so no working hours`;
  return [long, c.text, `${c.template.name} · Day ${c.cycleDay}`, ...(c.reasons.length ? [c.reasons.join(", ")] : [])].join("\n");
}

const LEGEND: [string, string][] = [
  ["ofs-work", "Working"], ["ofs-off", "Not working"], ["ofs-closed", "Closed"], ["ofs-away", "Time off"],
  ["ofs-work ofs-mark-away", "Part of the day off or closed"], ["ofs-none", "No assignment"],
];

export class WorkHoursCalendar implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private resourceId = "";
  private timeZoneCode: number | null = null;
  private zoneLabels = new Map<number, string>();
  private monthOffset = 0;
  private data: CalendarData | null = null;
  private message = "Loading work hours…";
  private loadToken = 0;
  private reloadTimer: number | undefined;
  private gridHandler = (): void => this.scheduleReload();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private grids: any[] = [];

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.root = document.createElement("div");
    this.root.className = "ofs-whc";
    container.appendChild(this.root);
    this.resourceId = this.entityId(context);
    this.timeZoneCode = context.parameters.timeZone.raw ?? null;
    this.watchSubgrids();
    void this.loadZoneLabel();
    void this.reload();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    // The form calls this often. Redraw only when something the calendar shows has changed, so a
    // click on the month buttons is never lost to a rebuild.
    this.context = context;
    const id = this.entityId(context);
    if (id !== this.resourceId) { this.resourceId = id; void this.reload(); return; }
    const code = context.parameters.timeZone.raw ?? null;
    if (code !== this.timeZoneCode) {
      this.timeZoneCode = code;
      void this.loadZoneLabel();
      this.render();
    }
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    window.clearTimeout(this.reloadTimer);
    for (const g of this.grids) g.removeOnLoad?.(this.gridHandler);
  }

  // ---------- Data ----------

  private entityId(context: ComponentFramework.Context<IInputs>): string {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (((context.mode as any).contextInfo?.entityId as string) ?? "").replace(/[{}]/g, "").toLowerCase();
  }

  /** New assignments and time off added in the subgrids below show at once. */
  private watchSubgrids(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page = (window as any).Xrm?.Page;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all: any[] = page?.ui?.controls?.get?.() ?? [];
    this.grids = all.filter((c) => c.getControlType?.() === "subgrid" && GRIDS.includes(c.getEntityName?.()));
    for (const g of this.grids) g.addOnLoad?.(this.gridHandler);
  }

  private scheduleReload(): void {
    if (!this.data) return; // the first load is still running and will see the same rows
    window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => void this.reload(), 300);
  }

  private async loadZoneLabel(): Promise<void> {
    const code = this.timeZoneCode;
    if (code === null || this.zoneLabels.has(code)) return;
    try {
      const r = await this.context.webAPI.retrieveMultipleRecords("timezonedefinition", `?$select=userinterfacename&$filter=timezonecode eq ${code}`);
      this.zoneLabels.set(code, (r.entities[0]?.userinterfacename as string) ?? "");
      this.render();
    } catch { /* the label is only a hint */ }
  }

  private zone(): string | null {
    if (this.timeZoneCode === null) return null;
    try { return ianaZone(this.timeZoneCode); } catch { return null; }
  }

  private today(): DateKey {
    return localDate(Date.now(), this.zone() ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  }

  /** The 1st of the month shown, in the resource's time zone. */
  private month(): DateKey {
    return monthStart(this.today(), this.monthOffset);
  }

  /** The month's weeks, from the user's first day of the week (C1). */
  private weeks(): (DateKey | null)[][] {
    return monthWeeks(this.month(), this.context.userSettings?.dateFormattingInfo?.firstDayOfWeek ?? 1);
  }

  private async reload(): Promise<void> {
    if (!this.resourceId) { this.data = null; this.message = "Save the resource first to see its work hours."; this.render(); return; }
    const token = ++this.loadToken;
    const weeks = this.weeks();
    const first = this.month();
    try {
      const data = await this.load(addDays(first, -1), addDays(first, weeks.length * 7 + 2));
      if (token !== this.loadToken) return; // a newer load has started
      this.data = data;
      this.message = "";
    } catch (e) {
      if (token !== this.loadToken) return;
      this.message = `Couldn't load the work hours: ${(e as Error).message}`;
    }
    this.render();
  }

  /** Reads the resource's assignments, their templates and rules, and the closures and time off between two dates. */
  private async load(from: DateKey, to: DateKey): Promise<CalendarData> {
    const api = this.context.webAPI;
    const id = this.resourceId;
    const between = `ofs_endtime gt ${from}T00:00:00Z and ofs_starttime lt ${to}T00:00:00Z`;
    const [a, o] = await Promise.all([
      api.retrieveMultipleRecords("ofs_workhourassignment",
        `?$select=_ofs_workhourtemplate_value,ofs_startdate,ofs_enddate,createdon&$filter=_ofs_resource_value eq ${id} and statecode eq 0`),
      api.retrieveMultipleRecords("ofs_timeoffrequest",
        `?$select=ofs_name,ofs_starttime,ofs_endtime&$filter=_ofs_resource_value eq ${id} and statecode eq 0 and ${between}`),
    ]);
    const assignments: CalendarData["assignments"] = a.entities.filter((x) => x._ofs_workhourtemplate_value && x.ofs_startdate).map((x) => ({
      templateId: x._ofs_workhourtemplate_value as string,
      startDate: (x.ofs_startdate as string).slice(0, 10),
      endDate: x.ofs_enddate ? (x.ofs_enddate as string).slice(0, 10) : null,
      createdOn: x.createdon as string,
    }));
    const timeOff: CalendarData["timeOff"] = o.entities.filter((x) => x.ofs_starttime && x.ofs_endtime).map((x) => ({
      name: (x.ofs_name as string) || "Time off", start: (x.ofs_starttime as string).slice(0, 16), end: (x.ofs_endtime as string).slice(0, 16),
    }));

    const templates = new Map<string, Template>();
    const closures: CalendarData["closures"] = [];
    const ids = [...new Set(assignments.map((x) => x.templateId))];
    if (ids.length) {
      const anyOf = (column: string, values: string[]) => values.map((v) => `${column} eq ${v}`).join(" or ");
      const [t, r] = await Promise.all([
        api.retrieveMultipleRecords("ofs_workhourtemplate",
          `?$select=ofs_name,ofs_repeateverydays,ofs_cyclestart,_ofs_businessclosurecalendar_value&$filter=${anyOf("ofs_workhourtemplateid", ids)}`),
        api.retrieveMultipleRecords("ofs_calendarrule",
          `?$select=_ofs_workhourtemplate_value,ofs_startday,ofs_endday,ofs_starttime,ofs_endtime&$filter=(${anyOf("_ofs_workhourtemplate_value", ids)}) and statecode eq 0`),
      ]);
      for (const x of t.entities) {
        templates.set(x.ofs_workhourtemplateid as string, {
          id: x.ofs_workhourtemplateid as string, name: (x.ofs_name as string) ?? "",
          repeatEveryDays: Number(x.ofs_repeateverydays) || 7,
          cycleStart: ((x.ofs_cyclestart as string) ?? "").slice(0, 10),
          closureCalendarId: (x._ofs_businessclosurecalendar_value as string) ?? null, rules: [],
        });
      }
      for (const x of r.entities) {
        if (x.ofs_startday == null || x.ofs_starttime == null || x.ofs_endtime == null) continue;
        templates.get(x._ofs_workhourtemplate_value as string)?.rules.push({
          startDay: x.ofs_startday as number, endDay: (x.ofs_endday as number) ?? null,
          startMinutes: (x.ofs_starttime as number) - PREFIX, endMinutes: (x.ofs_endtime as number) - PREFIX,
        });
      }
      for (const tpl of templates.values()) if (!tpl.cycleStart) tpl.rules = []; // no Cycle Start: no days can be worked out
      const calendars = [...new Set([...templates.values()].map((x) => x.closureCalendarId).filter((x): x is string => !!x))];
      if (calendars.length) {
        const c = await api.retrieveMultipleRecords("ofs_businessclosure",
          `?$select=ofs_name,ofs_starttime,ofs_endtime,_ofs_businessclosurecalendar_value&$filter=(${anyOf("_ofs_businessclosurecalendar_value", calendars)}) and statecode eq 0 and ${between}`);
        for (const x of c.entities) {
          if (!x.ofs_starttime || !x.ofs_endtime) continue;
          closures.push({ calendarId: x._ofs_businessclosurecalendar_value as string, name: (x.ofs_name as string) || "Closed",
            start: (x.ofs_starttime as string).slice(0, 16), end: (x.ofs_endtime as string).slice(0, 16) });
        }
      }
    }
    return { assignments, templates, closures, timeOff };
  }

  // ---------- Drawing ----------

  private render(): void {
    this.root.replaceChildren();
    const zone = this.zone();
    const first = this.month();
    const bar = el("div", "ofs-whc-bar");
    const zoneLabel = this.timeZoneCode !== null ? this.zoneLabels.get(this.timeZoneCode) : undefined;
    const title = el("div", "ofs-whc-title");
    title.append(el("span", "ofs-whc-month", monthFormat.format(asDate(first))),
      el("span", "ofs-whc-zone", zone ? `Times in the resource's time zone${zoneLabel ? `: ${zoneLabel}` : ""}` : ""));
    bar.append(
      title,
      button("‹", "Previous month", () => this.move(-1)),
      button("This month", "Back to this month", () => this.move(0)),
      button("›", "Next month", () => this.move(1)),
      button("Refresh", "Read the work hours again", () => void this.reload()),
    );
    this.root.appendChild(bar);
    if (this.message) { this.root.appendChild(el("div", "ofs-whc-message", this.message)); return; }
    if (this.timeZoneCode === null) { this.root.appendChild(el("div", "ofs-whc-message", "Set the resource's Time Zone to see its work hours.")); return; }
    if (!zone || !this.data) { this.root.appendChild(el("div", "ofs-whc-message", "The calendar can't show this time zone.")); return; }

    const weeks = this.weeks();
    const gridStart = addDays(first, -weeks[0].indexOf(first));
    const today = localDate(Date.now(), zone);
    const time = resourceTime(
      { timeZoneCode: this.timeZoneCode, ...this.data, bookings: [] },
      { start: localToInstant(gridStart, 0, zone), end: localToInstant(addDays(gridStart, weeks.length * 7 + 1), 0, zone) }, // + 1 day for night shifts
    );

    const table = el("table", "ofs-whc-table");
    const cols = el("colgroup");
    cols.append(colEl("ofs-week"), ...Array.from({ length: 7 }, () => colEl("")), colEl("ofs-hours"), colEl("ofs-template"));
    const head = el("tr");
    const weekHead = el("th", "", "Week");
    weekHead.title = "Week number (ISO 8601)";
    head.append(weekHead, ...Array.from({ length: 7 }, (_, i) => el("th", "", weekdayFormat.format(asDate(addDays(gridStart, i))))),
      el("th", "ofs-hours", "Hours"), el("th", "", "Template"));
    table.append(cols, head);

    let monthMinutes = 0, monthPlanned = 0;
    weeks.forEach((week, w) => {
      const rowStart = addDays(gridStart, w * 7);
      const tr = el("tr");
      // The ISO week of the row's Thursday, so a row starting on Sunday gets the week most of its days belong to.
      tr.appendChild(el("td", "ofs-weeknum", String(isoWeek(addDays(rowStart, (4 - weekday(rowStart) + 7) % 7)))));
      const cells: DayCell[] = [];
      for (const date of week) {
        if (!date) { tr.appendChild(el("td", "ofs-outside")); continue; }
        const c = dayCell(date, zone, time, this.data!);
        cells.push(c);
        const td = el("td", [`ofs-${c.kind}`, ...c.marks.map((m) => `ofs-mark-${m}`), date === today ? "ofs-today" : ""].filter(Boolean).join(" "));
        td.title = cellTitle(c);
        const num = el("div", "ofs-whc-date");
        num.appendChild(el("span", date === today ? "ofs-whc-todaynum" : "", String(Number(date.slice(8, 10)))));
        td.append(num, el("div", "ofs-whc-text", c.kind === "none" ? "" : c.text));
        tr.appendChild(td);
      }
      const minutes = cells.reduce((sum, c) => sum + c.minutes, 0);
      const planned = cells.reduce((sum, c) => sum + c.planned, 0);
      monthMinutes += minutes;
      monthPlanned += planned;
      tr.appendChild(hoursCell(minutes, planned, "this week"));
      const tpl = el("td", "ofs-tpl", templateText(cells, dateLabel));
      tpl.title = tpl.textContent ?? "";
      tr.appendChild(tpl);
      table.appendChild(tr);
    });
    const total = el("tr", "ofs-total");
    const label = el("td", "", `Total for ${monthFormat.format(asDate(first))}`);
    label.colSpan = 8;
    total.append(label, hoursCell(monthMinutes, monthPlanned, "this month"), el("td"));
    table.appendChild(total);

    const scroll = el("div", "ofs-whc-scroll");
    scroll.appendChild(table);
    const legend = el("div", "ofs-whc-legend");
    for (const [cls, text] of LEGEND) {
      const item = el("span", "ofs-whc-key");
      item.append(el("span", `ofs-whc-swatch ${cls}`), document.createTextNode(text));
      legend.appendChild(item);
    }
    this.root.append(scroll, legend);
  }

  private move(months: number): void {
    this.monthOffset = months === 0 ? 0 : this.monthOffset + months;
    void this.reload();
  }
}

/** Hours worked out for a week or the month. When closures or time off cut them, the template's hours show too (C6). */
function hoursCell(minutes: number, planned: number, period: string): HTMLTableCellElement {
  const reduced = minutes < planned;
  const td = el("td", `ofs-hours${reduced ? " ofs-reduced" : ""}`, reduced ? `${hoursText(minutes)} of ${hoursText(planned)}` : hoursText(minutes));
  td.title = reduced ? `Closures and time off take ${hoursText(planned - minutes)} hours ${period}` : `${hoursText(minutes)} working hours ${period}`;
  return td;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function colEl(cls: string): HTMLTableColElement {
  return el("col", cls);
}
function button(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", "ofs-whc-btn", text);
  b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.onclick = onClick;
  return b;
}
