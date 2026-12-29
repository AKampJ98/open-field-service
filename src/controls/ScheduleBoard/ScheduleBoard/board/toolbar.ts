// The board's top bar, kept to one row so the timeline gets the space: dates, time scale and zoom
// (BL15.1, BL15.14); the resource view, name search and the quick filter row (BL15.2, BL15.12,
// BL15.13); undo, refresh, the board time zone and the legend (BL15.10, BL15.15); the Find
// availability chips (BL15.11); and actions on selected bookings (BL15.7).

import type { Board, FindState } from "./board";
import type { Timeline } from "./timeline";
import { button, dialog, h, icon, iconButton, multiSelect, select } from "./dom";
import { dayNumber, type DateKey } from "../../../shared/availability";
import { dropMinutes, formatDuration, parseDuration, searchDates, NO_TERRITORY } from "../../../shared/board";

const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const rangeFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) as Intl.DateTimeFormat & { formatRange?(a: Date, b: Date): string };
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const asDate = (d: DateKey) => new Date(dayNumber(d) * 86400000);
const rangeLabel = (a: Date, b: Date) => rangeFormat.formatRange?.(a, b) ?? `${shortDate.format(a)} – ${rangeFormat.format(b)}`;
const ZOOM_MIN = 4, ZOOM_MAX = 240;
const toSlider = (px: number) => Math.round((Math.log(px / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN)) * 100);
const fromSlider = (v: number) => ZOOM_MIN * Math.pow(ZOOM_MAX / ZOOM_MIN, v / 100);
/** "(GMT+01:00) Brussels, Copenhagen, Madrid, Paris" → "GMT+01:00". */
const shortZone = (name: string) => /^\(([^)]+)\)/.exec(name)?.[1] ?? name;

type PopName = "zone" | "legend";

export class Toolbar {
  readonly el = h("header", { cls: "ofs-sb-toolbar" });
  private nameSearch = h("input", { cls: "ofs-sb-input", attrs: { type: "search", placeholder: "Search resources", "aria-label": "Search resources by name" } });
  private searchBox = h("span", { cls: "ofs-sb-searchbox" }, icon("search"), this.nameSearch);
  private zoom = h("input", { cls: "ofs-sb-zoom", attrs: { type: "range", min: "0", max: "100", "aria-label": "Zoom" }, title: "Zoom (Ctrl+scroll on the timeline)" });
  private searchTimer: number | undefined;
  /** The open popover: the time zone (click) or the legend (click to keep it open; it also shows on hover). */
  private open: PopName | null = null;
  /** The floating bar for selected bookings (BL15.7); the page places it over the timeline. */
  readonly selection = h("div", { cls: "ofs-sb-selectionwrap" });

  constructor(private board: Board, private timeline: Timeline, private root: HTMLElement) {
    this.nameSearch.addEventListener("input", () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => void this.board.setQuick({ name: this.nameSearch.value }), 350);
    });
    this.zoom.addEventListener("input", () => this.timeline.zoomTo(fromSlider(Number(this.zoom.value))));
    this.timeline.onZoom = () => { this.zoom.value = String(toSlider(this.board.settings.pxPerHour)); };
    document.addEventListener("pointerdown", this.outside, true);
  }

  destroy(): void {
    document.removeEventListener("pointerdown", this.outside, true);
    this.setOpen(null);
  }

  render(): void {
    const b = this.board;
    const s = b.settings;
    const days = b.days();
    const label = days.length === 1 ? dayLabel.format(asDate(days[0])) : rangeLabel(asDate(days[0]), asDate(days[days.length - 1]));
    // The range is the date button: the date field covers it, so a click anywhere opens the browser's date picker.
    const goto = h("input", { cls: "ofs-sb-dateinput", attrs: { type: "date", "aria-label": "Go to date" } });
    goto.value = b.firstDay;
    // A year still being typed (0002, 0020…) is ignored.
    goto.addEventListener("change", () => { if (/^\d{4}-\d{2}-\d{2}$/.test(goto.value) && goto.value >= "1900") b.goTo(goto.value); });
    const dateButton = h("label", { cls: "ofs-sb-datebtn", title: `${label}. Select to go to a date.` }, icon("calendar"), h("span", { cls: "ofs-sb-range", text: label }), goto);
    const lengths = s.scale === "hours"
      ? Array.from({ length: 14 }, (_, i) => ({ value: i + 1, label: `${i + 1} day${i ? "s" : ""}` }))
      : Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1} week${i ? "s" : ""}` }));
    // The box shows the filter in force; Save as view moves it into the view and clears it.
    if (document.activeElement !== this.nameSearch && this.nameSearch.value !== b.quick.name) this.nameSearch.value = b.quick.name;
    this.zoom.value = String(toSlider(s.pxPerHour));
    this.zoom.hidden = s.scale !== "hours";
    const views = b.resourceViews.map((v) => ({ value: v.id, label: v.personal ? `${v.name} (mine)` : v.name }));
    const filterCount = b.quick.categories.length + b.quick.characteristics.length + (b.quick.resourceType != null ? 1 : 0) + b.quick.territories.length;

    const zoneName = b.timeZones.find((z) => z.code === b.zoneCode)?.name ?? "";
    const otherZone = b.zone !== b.userZone; // said in the popover, not highlighted on the button
    const zonePicker = select("Board time zone", b.timeZones.map((z) => ({ value: z.code, label: z.name })), b.zoneCode, (code) => { this.setOpen(null); b.changeTimeZone(code); }, "ofs-sb-zone");
    const zone = this.pop("zone", "Time zone",
      iconButton("clock", `Board time zone: ${zoneName || "loading"}`, () => this.toggle("zone"), { text: shortZone(zoneName) || "Time zone", cls: "ofs-sb-zonebtn" }),
      h("div", { cls: "ofs-sb-popform" }, h("label", { cls: "ofs-sb-field" }, "Board time zone", zonePicker),
        h("div", { cls: "ofs-sb-muted", text: otherZone ? "Not your own time zone. Times on the board and in Move to use this one." : "Times on the board and in Move to use this time zone." })));
    const legend = this.pop("legend", "Legend", iconButton("info", "Legend", () => this.toggle("legend")), this.legend(), true);

    const row1 = h("div", { cls: "ofs-sb-row1" },
      h("div", { cls: "ofs-sb-seg", attrs: { role: "group", "aria-label": "Dates" } },
        iconButton("left", "Earlier", () => b.move(-1)),
        button("Today", () => { this.timeline.followNow(); b.move(0); }, { title: "Go to today and the current time" }),
        iconButton("right", "Later", () => b.move(1))),
      dateButton,
      h("div", { cls: "ofs-sb-seg", attrs: { role: "group", "aria-label": "Time scale" } },
        button("Hours", () => b.setScale("hours"), { pressed: s.scale === "hours", cls: s.scale === "hours" ? "ofs-sb-on" : "" }),
        button("Days", () => b.setScale("days"), { pressed: s.scale === "days", cls: s.scale === "days" ? "ofs-sb-on" : "" }),
        button("Weeks", () => b.setScale("weeks"), { pressed: s.scale === "weeks", cls: s.scale === "weeks" ? "ofs-sb-on" : "", title: "Each resource's booked time per week (BL21.7)" })),
      select(s.scale === "hours" ? "Number of days" : "Number of weeks", lengths, s.scale === "hours" ? s.days : s.weeks, (n) => b.setLength(n)),
      this.zoom,
      s.scale === "weeks" ? null : iconButton("collapse", "Hide non-working hours: leave out time when none of the shown resources works (4 hours or more)", () => b.setHideNonWorking(!s.hideNonWorking),
        { pressed: s.hideNonWorking, cls: `ofs-sb-hidebtn${s.hideNonWorking ? " ofs-sb-on" : ""}` }),
      // BL21.11: only when Calculate Travel is on in Field Service Settings.
      b.flex.travel.on ? button("Travel", () => b.setShowTravel(!s.showTravel), { pressed: s.showTravel, cls: `ofs-sb-travelbtn${s.showTravel ? " ofs-sb-on" : ""}`, title: "Show the estimated travel in front of visits and in the workload" }) : null,
      h("span", { cls: "ofs-sb-spacer" }),
      select("Resource view", views, s.resourceViewId ?? "", (id) => void b.setResourceView(id), "ofs-sb-view"),
      this.searchBox,
      iconButton("filter", "Filters: territory, category, characteristic, resource type and canceled bookings", () => this.toggleFilters(),
        { text: filterCount ? `Filters (${filterCount})` : "Filters", pressed: s.filtersOpen, cls: `ofs-sb-filterbtn${s.filtersOpen ? " ofs-sb-on" : ""}${filterCount ? " ofs-sb-active" : ""}` }),
      h("span", { cls: "ofs-sb-divider", attrs: { "aria-hidden": "true" } }),
      iconButton("undo", "Undo the last move, reassignment or resize made on this board", () => void b.undoLast(), { disabled: !b.undo.size }),
      iconButton("refresh", "Refresh (also every 60 seconds)", () => void b.refresh()),
      zone, legend);

    const rows: HTMLElement[] = [row1];
    if (s.filtersOpen) {
      const types = [{ value: -1, label: "Any resource type" }, ...b.resourceTypes.map((t) => ({ value: t.value, label: t.label }))];
      const canceledToggle = h("label", { cls: "ofs-sb-toggle" }, (() => {
        const c = h("input", { attrs: { type: "checkbox" } });
        c.checked = s.showCanceled;
        c.addEventListener("change", () => b.setToggle("showCanceled", c.checked));
        return c;
      })(), "Show canceled bookings");
      const alsoRequirements = h("label", { cls: "ofs-sb-toggle", title: "Only requirements in the chosen territories (BL18.6)" }, (() => {
        const c = h("input", { attrs: { type: "checkbox", "aria-label": "Also filter requirements" } });
        c.checked = s.filterRequirementsByTerritory;
        c.addEventListener("change", () => void b.setFilterRequirements(c.checked));
        return c;
      })(), "Also filter requirements");
      const territoryOptions = [{ id: NO_TERRITORY, name: "No territory" }, ...b.territories];
      rows.push(h("div", { cls: "ofs-sb-row2", attrs: { role: "group", "aria-label": "Filters" } },
        b.territories.length ? multiSelect("Territory", territoryOptions, b.quick.territories, (ids) => void b.setQuick({ territories: ids })) : null,
        b.territories.length ? alsoRequirements : null,
        multiSelect("Category", b.categories, b.quick.categories, (ids) => void b.setQuick({ categories: ids })),
        multiSelect("Characteristic", b.characteristics, b.quick.characteristics, (ids) => void b.setQuick({ characteristics: ids })),
        select("Resource type", types, b.quick.resourceType ?? -1, (v) => void b.setQuick({ resourceType: v === -1 ? null : v })),
        canceledToggle,
        h("span", { cls: "ofs-sb-spacer" }),
        filterCount ? button("Clear filters", () => void b.setQuick({ categories: [], characteristics: [], resourceType: null, territories: [] }), { title: "Clear the territory, category, characteristic and resource type filters" }) : null,
        button("Save as view", () => void this.saveAsView(), { title: "Save the resource view and quick filters as your own view" })));
    }
    if (b.find) rows.push(this.findPanel(b.find));
    this.selection.replaceChildren();
    this.selection.hidden = !b.selectedBookings.size;
    if (b.selectedBookings.size) {
      const n = b.selectedBookings.size;
      // A floating bar, so the timeline doesn't move under the pointer while bookings are picked.
      this.selection.append(h("div", { cls: "ofs-sb-selection", attrs: { role: "toolbar", "aria-label": "Selected bookings" } },
        h("span", { cls: "ofs-sb-strong", text: `${n} booking${n === 1 ? "" : "s"} selected` }),
        button("Move by…", () => void this.moveBy()), button("Reassign to…", () => void this.reassign()),
        button("Clear selection", () => b.clearSelection())));
    }
    this.el.replaceChildren(...rows);
  }

  /**
   * BL15.11: Find availability's filters, each one changeable: the dates, the duration of free time, the
   * characteristics (all of them), categories (any of them) and the resource type. They change the search
   * only, never the requirement.
   */
  private findPanel(f: FindState): HTMLElement {
    const b = this.board;
    const name = [f.requirement.workOrderName || f.requirement.name, f.requirement.account].filter(Boolean).join(" · ");
    const field = (label: string, title: string, ...controls: (Node | null)[]) => h("div", { cls: "ofs-sb-ffield", title }, h("span", { cls: "ofs-sb-flabel", text: label }), ...controls);
    const remove = (what: string, fn: () => void) => button("×", fn, { cls: "ofs-sb-chipx", title: `Remove ${what}` });
    const off = (text: string, set: string, fn: () => void) => [h("span", { cls: "ofs-sb-muted", text }), button(set, fn, { cls: "ofs-sb-linkbtn", title: `${set} from the requirement` })];

    let dates: HTMLElement;
    if (f.dates) {
      const from = h("input", { cls: "ofs-sb-input ofs-sb-fdate", attrs: { type: "date", "aria-label": "Find from date" } });
      const to = h("input", { cls: "ofs-sb-input ofs-sb-fdate", attrs: { type: "date", "aria-label": "Find to date" } });
      from.value = f.dates.from;
      to.value = f.dates.to;
      const ok = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900";
      const apply = () => { if (ok(from.value) && ok(to.value) && from.value <= to.value && (from.value !== f.dates!.from || to.value !== f.dates!.to)) void b.changeFind({ dates: { from: from.value, to: to.value } }); };
      from.addEventListener("change", apply);
      to.addEventListener("change", apply);
      dates = f.assign ? field("Dates", "Rank the technicians on these days. The job keeps its own From Date and To Date.", from, h("span", { text: "–" }), to)
        : field("Dates", "Search these dates. The board shows them.", from, h("span", { text: "–" }), to, remove("the dates", () => void b.changeFind({ dates: null })));
    } else dates = field("Dates", "Any dates: the search covers the dates on the board.", ...off("Dates on the board", "Set dates", () => void b.changeFind({ dates: searchDates(f.requirement, b.today()) })));

    let duration: HTMLElement;
    if (f.minutes != null) {
      const minutes = f.minutes;
      const set = (m: number) => { const v = Math.min(1440, Math.max(15, m)); if (v !== minutes) void b.changeFind({ minutes: v }); };
      const box = h("input", { cls: "ofs-sb-input ofs-sb-fdur", attrs: { type: "text", inputmode: "decimal", "aria-label": "Duration" }, title: "Type 2:30, 2.5 or 90 min, or use − and +" });
      box.value = formatDuration(minutes);
      box.addEventListener("change", () => { const m = parseDuration(box.value); if (m) set(m); else box.value = formatDuration(minutes); });
      box.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") box.blur();
        if (ev.key === "ArrowUp") { ev.preventDefault(); set(minutes + 15); }
        if (ev.key === "ArrowDown") { ev.preventDefault(); set(minutes - 15); }
      });
      const stepper = h("span", { cls: "ofs-sb-stepper" }, button("−", () => set(minutes - 15), { cls: "ofs-sb-step", title: "15 minutes shorter" }), box, button("+", () => set(minutes + 15), { cls: "ofs-sb-step", title: "15 minutes longer" }));
      duration = f.assign ? field("Work", "The hours of work the plan places for each technician. Changes apply to this search only, not to the requirement.", stepper)
        : field("Duration", "Only resources with a continuous free slot at least this long. New bookings get this length.", stepper, remove("the free-time filter", () => void b.changeFind({ minutes: null })));
    } else duration = field("Duration", "Any free time: resources show whether or not they are free.", ...off("Any free time", "Set duration", () => void b.changeFind({ minutes: dropMinutes(f.requirement.duration, b.booked.get(f.requirement.id) ?? 0) })));

    const known = (id: string) => b.characteristics.find((c) => c.id === id) ?? f.characteristics.find((c) => c.id === id);
    const characteristics = field("Characteristics", "Only resources with all of these characteristics.",
      ...f.characteristics.map((c) => h("span", { cls: "ofs-sb-chip-filter" }, c.name, remove(c.name, () => void b.changeFind({ characteristics: f.characteristics.filter((x) => x.id !== c.id) })))),
      multiSelect("Add characteristic", b.characteristics, f.characteristics.map((c) => c.id), (ids) => void b.changeFind({ characteristics: ids.map(known).filter((c): c is NonNullable<typeof c> => !!c) }), f.characteristics.length ? "+" : "+ Add"));
    const types = [{ value: -1, label: "Any" }, ...b.resourceTypes.map((t) => ({ value: t.value, label: t.label }))];
    const category = field("Category", "Only resources in any of these categories.",
      multiSelect("Find category", b.categories, f.categories, (ids) => void b.changeFind({ categories: ids }), f.categories.length ? `${f.categories.length} chosen` : "Any"));
    const type = field("Type", "Only resources of this type.", select("Find resource type", types, f.resourceType ?? -1, (v) => void b.changeFind({ resourceType: v === -1 ? null : v })));
    // BL18.7: the requirement's territory, removable, and set again from the requirement.
    const req = f.requirement;
    const territory = f.territory
      ? field("Territory", "Only resources in this territory.", h("span", { cls: "ofs-sb-chip-filter" }, f.territory.name, remove(f.territory.name, () => void b.changeFind({ territory: null }))))
      : req.territoryId ? field("Territory", "Any territory.", ...off("Any territory", "Set territory", () => void b.changeFind({ territory: { id: req.territoryId!, name: req.territoryName } }))) : null;

    if (f.assign) {
      // BL21.2: Assign, the Find availability way: the people the chips leave, soonest done first.
      const people = b.resources.filter((r) => b.mayHaveJobs(r));
      const shown = b.visibleResources();
      const hidden = people.filter((r) => !shown.includes(r));
      const restricted = hidden.filter((r) => f.assign!.restricted.has(r.id));
      const count = f.computing ? "Working out who has room…" : `${shown.length} of ${people.length} people · soonest done first`;
      const why = hidden.length ? `Not shown: ${hidden.map((r) => `${r.name}${f.assign!.restricted.has(r.id) ? " (Restricted)" : ""}`).join(", ")}.${hidden.length > restricted.length ? " Change or remove a chip to see more." : ""}` : "Everyone in the resource view is shown.";
      return h("div", { cls: "ofs-sb-find ofs-sb-assignbar", attrs: { role: "group", "aria-label": "Assign" } },
        h("div", { cls: "ofs-sb-findhead" }, icon("person"), h("span", { cls: "ofs-sb-strong", text: "Assign" }), h("span", { cls: "ofs-sb-findname", text: name, title: "The window becomes the job's dates when you change it and assign. The other chips apply to this search only." })),
        dates, duration, characteristics, territory, category, type,
        h("span", { cls: "ofs-sb-spacer" }),
        h("span", { cls: "ofs-sb-muted", text: count, title: why, attrs: { "aria-live": "polite" } }),
        button("Close", () => b.clearFind(), { title: "End Assign" }),
        h("div", { cls: "ofs-sb-findhint", text: "Assign, or drop the job on a name: the technician picks the time within the window. Drop it on a day or a time to book it there instead, as in Find availability." }));
    }
    const count = f.computing ? "Finding free time…" : `${b.visibleResources().length} of ${b.resources.length} resources`;
    return h("div", { cls: "ofs-sb-find", attrs: { role: "group", "aria-label": "Find availability" } },
      h("div", { cls: "ofs-sb-findhead" }, icon("search"), h("span", { cls: "ofs-sb-strong", text: "Find availability" }), h("span", { cls: "ofs-sb-findname", text: name, title: "Changes here apply to this search only, not to the requirement." })),
      dates, duration, characteristics, territory, category, type,
      h("span", { cls: "ofs-sb-spacer" }),
      h("span", { cls: "ofs-sb-muted", text: count, attrs: { "aria-live": "polite" } }),
      button("Close", () => b.clearFind(), { title: "End Find availability" }),
      // BL15.11: a click on a resource's time opens Book with Find's duration from there.
      h("div", { cls: "ofs-sb-findhint", text: `Click a time on a resource to book ${formatDuration(b.bookingMinutes(req))} from there.` }));
  }

  /** What the colours and patterns on the timeline mean. */
  private legend(): HTMLElement {
    const item = (cls: string, text: string) => h("li", {}, h("i", { cls: `ofs-sb-key ${cls}` }), text);
    return h("ul", { cls: "ofs-sb-legend" },
      item("ofs-sb-key-work", "Working hours"),
      item("ofs-sb-off", "Not working, closed or time off"),
      item("ofs-sb-key-card", "Booking: status colour, priority stripe"),
      item("ofs-sb-key-crew", "A crew's job: one bar for its members' bookings"),
      h("li", {}, h("i", { cls: "ofs-sb-key ofs-sb-key-heart", text: "♥" }), "Preferred for the job or customer (Find availability)"),
      item("ofs-sb-mark-overlap", "Overlaps another booking"),
      item("ofs-sb-mark-outside", "Outside working hours"),
      item("ofs-sb-slot", "Free slot (Find availability)"),
      item("ofs-sb-key-now", "Current time"),
      item("ofs-sb-key-gap", "Hidden time (Hide non-working hours)"),
      h("li", {}, h("i", { cls: "ofs-sb-key ofs-sb-key-phone", text: "📱" }), "Planned by the technician"),
      ...(this.board.flex.travel.on ? [item("ofs-sb-travel", "Estimated travel")] : []),
      h("li", { cls: "ofs-sb-legendhead", text: "Load bars" }),
      item("ofs-sb-wbooked", "Booked"),
      item("ofs-sb-wfree", "Free"),
      item("ofs-sb-woff", "Time off, closed or already past"));
  }

  private toggleFilters(): void {
    this.board.setLayout({ filtersOpen: !this.board.settings.filtersOpen });
    this.render();
  }

  /** A button with a panel under it. The legend's panel also shows while the pointer is over its button. */
  private pop(name: PopName, label: string, trigger: HTMLButtonElement, content: HTMLElement, hover = false): HTMLElement {
    const open = this.open === name;
    trigger.setAttribute("aria-expanded", String(open));
    trigger.setAttribute("aria-haspopup", "dialog");
    const panel = h("div", { cls: "ofs-sb-poppanel", attrs: { role: "dialog", "aria-label": label } }, h("div", { cls: "ofs-sb-popbox" }, content));
    const wrap = h("div", { cls: `ofs-sb-pop${hover ? " ofs-sb-pop-hover" : ""}${open ? " ofs-sb-pop-open" : ""}`, attrs: { "data-pop": name } }, trigger, panel);
    wrap.addEventListener("mouseenter", () => this.place(wrap));
    wrap.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || this.open !== name) return;
      ev.stopPropagation();
      this.setOpen(null);
      trigger.focus();
    });
    return wrap;
  }

  private toggle(name: PopName): void { this.setOpen(this.open === name ? null : name); }

  /** Opens or closes a popover in place. The time zone list holds off the automatic refresh while it is open. */
  private setOpen(name: PopName | null): void {
    if (name === this.open) return;
    if (this.open === "zone") this.board.busy--;
    if (name === "zone") this.board.busy++;
    this.open = name;
    for (const w of this.el.querySelectorAll<HTMLElement>("[data-pop]")) {
      const on = w.dataset.pop === name;
      w.classList.toggle("ofs-sb-pop-open", on);
      w.querySelector(":scope > button")?.setAttribute("aria-expanded", String(on));
    }
    const wrap = name ? this.el.querySelector<HTMLElement>(`[data-pop="${name}"]`) : null;
    if (wrap) this.place(wrap);
    if (name === "zone") wrap?.querySelector("select")?.focus();
  }

  /** A panel opens towards the side of the board with more room, so it is never cut off at the edge. */
  private place(wrap: HTMLElement): void {
    const board = this.root.getBoundingClientRect();
    const r = wrap.getBoundingClientRect();
    wrap.classList.toggle("ofs-sb-pop-left", r.left + r.width / 2 < board.left + board.width / 2);
  }

  private outside = (ev: Event): void => {
    if (!this.open) return;
    const wrap = this.el.querySelector(`[data-pop="${this.open}"]`);
    if (!wrap || !wrap.contains(ev.target as Node)) this.setOpen(null);
  };

  private async saveAsView(): Promise<void> {
    const input = h("input", { cls: "ofs-sb-input", attrs: { type: "text", maxlength: "200", "aria-label": "View name" } });
    input.value = `${this.board.resourceView()?.name ?? "Resources"} (filtered)`;
    const name = await this.modal("Save as view", h("label", { cls: "ofs-sb-field" }, "Name", input), () => input.value.trim() || null, "Save");
    if (name) await this.board.saveAsView(name);
  }

  private async moveBy(): Promise<void> {
    const num = (label: string) => { const i = h("input", { cls: "ofs-sb-input ofs-sb-num", attrs: { type: "number", step: "1", value: "0", "aria-label": label } }); return i; };
    const d = num("Days"), hh = num("Hours"), mm = num("Minutes");
    mm.step = "15";
    const dir = select("Direction", [{ value: "later", label: "Later" }, { value: "earlier", label: "Earlier" }], "later", () => undefined);
    const body = h("div", { cls: "ofs-sb-fields" }, h("label", { cls: "ofs-sb-field" }, "Days", d), h("label", { cls: "ofs-sb-field" }, "Hours", hh), h("label", { cls: "ofs-sb-field" }, "Minutes", mm), h("label", { cls: "ofs-sb-field" }, "Direction", dir));
    const minutes = await this.modal("Move by", body, () => {
      const total = (Number(d.value) || 0) * 1440 + (Number(hh.value) || 0) * 60 + (Number(mm.value) || 0);
      return total > 0 ? (dir.value === "earlier" ? -total : total) : null;
    }, "Move");
    if (minutes) await this.board.moveSelected(minutes, null);
  }

  private async reassign(): Promise<void> {
    const options = this.board.resources.filter((r) => !this.board.isCrew(r)).map((r) => ({ value: r.id, label: r.name }));
    const pick = select("Resource", options, options[0]?.value ?? "", () => undefined);
    const id = await this.modal("Reassign to", h("label", { cls: "ofs-sb-field" }, "Resource", pick), () => pick.value || null, "Reassign");
    if (id) await this.board.moveSelected(0, id);
  }

  /** A dialog that holds off the automatic refresh while it is open. */
  async modal<T>(title: string, body: HTMLElement, read: () => T | null, ok: string, danger = false): Promise<T | null> {
    this.board.busy++;
    try { return await dialog(this.root, title, body, read, ok, danger); } finally { this.board.busy--; }
  }
}

