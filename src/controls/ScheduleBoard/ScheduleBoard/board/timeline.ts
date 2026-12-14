// The resource timeline (BL15.2, BL15.3): rows of resources with their working time, bookings and
// free slots, in the Hours or Days scale, and the drags that book, move and resize (BL15.5, BL15.6).
// Marking empty time opens the Book dialog (BL15.16), and Hide non-working hours leaves out time when
// nobody works (BL15.17). Only the rows on screen are drawn and loaded.

import type { Board, DisplayRow, RowState } from "./board";
import { h, textOn } from "./dom";
import { addDays, localDate, subtractIntervals, totalMinutes, type DateKey, type Interval } from "../../../shared/availability";
import {
  clock, dayStarts, hourTicks, instantAt, isCanceled, isHidden, lanes, minutesIn, outsideHours, overlaps, preferenceText, snap, tickStep, visibleSegments, xOf,
  MINUTE, type BoardBooking, type BoardResource, type HourGeometry, type HourSegment,
} from "../../../shared/board";
import { isBarId, type CrewBar } from "../../../shared/crews";
import { ianaZone } from "../../../shared/availability";

export const NAME_W = 236;
const ROW_H = { hours: 54, days: 76 };
/** Rows of a crew's members under its expanded line are lower, so they read as part of the crew (BL20.4). */
const MEMBER_H = { hours: 34, days: 48 };
const MIN_DAY_W = 112;

export interface TimelineHooks {
  openMenu(ev: MouseEvent, booking: BoardBooking): void;
  /** Right-click on a crew's bar (BL20.5). */
  openCrewMenu(ev: MouseEvent, bar: CrewBar<BoardBooking>): void;
  /** A crew's bar dropped on another crew's row: confirm, then hand the job over (BL20.5). */
  handOver(barId: string, toCrewId: string, start: number, end: number): void;
  /** Empty time marked on a resource (a drag, or a double-click with no end yet): the Book dialog (BL15.16). */
  openBook(resourceId: string, start: number, end: number | null): void;
}

interface Drag {
  /** resize: the end is dragged; resize-start: the start is dragged, which lengthens the booking back in time. */
  kind: "move" | "resize" | "resize-start" | "create" | "mark";
  bookingId?: string;
  requirementId?: string;
  /** Marking: the resource and the time where the drag began. */
  resourceId?: string;
  anchor?: number;
  x0: number; y0: number;
  started: boolean;
  offset: number;
  duration: number;
  origin?: { start: number; end: number; resourceId: string };
  ghost?: HTMLElement;
  /** The row index the drag began on (marking, resizing). */
  row?: number;
  /** Where it would land: the row under the pointer, or a reason it can't land there (shown on the ghost). */
  target: { resourceId: string; start: number; end: number; row: number; blocked?: string } | null;
}

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const gapFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const shortDayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", timeZone: "UTC" });
const asDate = (d: DateKey) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
const dayNumberOf = (d: DateKey) => Math.round(asDate(d).getTime() / 86400000);
const hours = (min: number) => `${Math.round(min / 6) / 10}`;

export class Timeline {
  readonly el: HTMLDivElement;
  private head = h("div", { cls: "ofs-sb-head" });
  private body = h("div", { cls: "ofs-sb-body" });
  private drag: Drag | null = null;
  private suppressClick = false;
  private frame = 0;
  private rangeKey = "";
  private visible: DisplayRow[] = [];
  /** Set by Today: the next drawing scrolls to the current time even when the range stays the same. */
  private toNow = false;
  /** Hide non-working hours: the time left out, and the shown stretches of the Hours scale. */
  private hidden: Interval[] = [];
  private hiddenKey = "";
  private segments: HourSegment[] | undefined;
  /** The last click on empty time, to tell a double-click (the rows are redrawn between the two clicks). */
  private lastClick: { at: number; resourceId: string; x: number } | null = null;
  private size = { w: 0, h: 0 };
  /** The timeline's space changes with the window, the filter row and the requirement pane. */
  private resize = new ResizeObserver(() => {
    const w = this.el.clientWidth, height = this.el.clientHeight;
    if (w === this.size.w && height === this.size.h) return;
    const wider = w !== this.size.w;
    this.size = { w, h: height };
    cancelAnimationFrame(this.frame);
    // Day columns share the width, so the Days scale draws again; otherwise only rows can come into view.
    this.frame = requestAnimationFrame(() => (wider && this.scale === "days" ? this.render() : this.renderRows()));
  });

  constructor(private board: Board, private hooks: TimelineHooks) {
    this.el = h("div", { cls: "ofs-sb-timeline", attrs: { role: "grid", "aria-label": "Resources and bookings" } });
    this.el.append(this.head, this.body);
    this.el.addEventListener("scroll", () => { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.renderRows()); });
    this.el.addEventListener("wheel", (ev) => this.onWheel(ev), { passive: false });
    document.addEventListener("pointermove", this.onMove);
    document.addEventListener("pointerup", this.onUp);
    document.addEventListener("keydown", this.onKey);
    document.addEventListener("pointercancel", this.cancelDrag);
    window.addEventListener("blur", this.cancelDrag);
    this.resize.observe(this.el);
  }

  destroy(): void {
    this.resize.disconnect();
    document.removeEventListener("pointermove", this.onMove);
    document.removeEventListener("pointerup", this.onUp);
    document.removeEventListener("keydown", this.onKey);
    document.removeEventListener("pointercancel", this.cancelDrag);
    window.removeEventListener("blur", this.cancelDrag);
  }

  private get scale(): "hours" | "days" { return this.board.settings.scale; }
  private get rowH(): number { return ROW_H[this.scale]; }
  /** Where each shown row starts and how high it is; member rows under an expanded crew are lower. */
  private tops: number[] = [];
  private heights: number[] = [];
  private totalH = 0;
  private layoutRows(): void {
    this.tops = [];
    this.heights = [];
    let y = 0;
    for (const r of this.visible) {
      const height = r.memberOf ? MEMBER_H[this.scale] : ROW_H[this.scale];
      this.tops.push(y);
      this.heights.push(height);
      y += height;
    }
    this.totalH = y;
  }
  /** The row at a height in the timeline's body (the last one below the end). */
  private indexAt(y: number): number {
    let lo = 0, hi = this.tops.length - 1, hit = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (this.tops[mid] <= y) { hit = mid; lo = mid + 1; } else hi = mid - 1; }
    return hit;
  }
  private geometry(): HourGeometry { return { start: this.board.range().start, pxPerHour: this.board.settings.pxPerHour, segments: this.segments }; }
  /** The days drawn: in the Days scale, Hide non-working hours leaves out days when nobody works. */
  private days(): DateKey[] { return this.scale === "days" ? this.board.shownDays(this.hidden) : this.board.days(); }
  private dayWidth(): number { return Math.max(MIN_DAY_W, Math.floor((this.el.clientWidth - NAME_W - 2) / this.days().length)); }
  /** A strong line where a week starts, and where hidden days were left out. */
  private majorDay(days: DateKey[], i: number): boolean {
    if (i === 0) return true;
    if (dayNumberOf(days[i]) - dayNumberOf(days[i - 1]) > 1) return true;
    return asDate(days[i]).getUTCDay() === this.board.host.firstDayOfWeek;
  }

  /** Works out the hidden time; true when it changed since the last drawing. */
  private updateHidden(): boolean {
    const hidden = this.board.hiddenTime() ?? [];
    const key = hidden.map((g) => `${g.start}-${g.end}`).join(",");
    if (key === this.hiddenKey) return false;
    this.hiddenKey = key;
    this.hidden = hidden;
    this.segments = hidden.length && this.scale === "hours" ? visibleSegments(this.board.range(), hidden) : undefined;
    return true;
  }
  private width(): number {
    return this.scale === "hours" ? Math.ceil(xOf(this.geometry(), this.board.range().end)) : this.dayWidth() * this.days().length;
  }

  /** Redraws the header and all visible rows. Keeps the scroll position unless the range changed. */
  render(): void {
    this.visible = this.board.displayRows();
    this.layoutRows();
    this.hiddenKey = "\u0000"; // always work out again on a full drawing
    this.updateHidden();
    const width = this.width();
    this.head.replaceChildren(this.renderHead(width));
    this.body.style.height = `${Math.max(this.rowH, this.totalH)}px`;
    this.body.style.width = `${NAME_W + width}px`;
    // Once more when loading ends, as the first drawing can come before the board has its full size.
    const key = `${this.board.firstDay}|${this.scale}|${this.board.days().length}|${this.board.zoneCode}|${this.board.loading}|${this.board.settings.hideNonWorking}`;
    if (key !== this.rangeKey || this.toNow) {
      this.rangeKey = key;
      this.toNow = false;
      this.el.scrollLeft = this.startScroll();
    }
    this.renderRows();
  }

  /** Today asks for this: the next drawing scrolls to the current time. */
  followNow(): void { this.toNow = true; }

  /**
   * Where a new range opens. Hours: on the current time when the range includes it, with the last
   * two hours (at most a quarter of the width) still in sight; other days at 06:00. Days: on the day before today.
   */
  private startScroll(): number {
    if (this.scale === "hours") {
      const g = this.geometry();
      const now = Date.now();
      const range = this.board.range();
      if (now >= range.start && now < range.end) return Math.max(0, xOf(g, now) - Math.min(2 * g.pxPerHour, Math.max(0, this.el.clientWidth - NAME_W) / 4));
      return Math.max(0, xOf(g, this.board.at(this.board.firstDay, 6 * 60)) - 8);
    }
    const i = this.days().indexOf(this.board.today());
    return i > 0 ? (i - 1) * this.dayWidth() : 0;
  }

  // ---------- Header ----------

  private renderHead(width: number): HTMLElement {
    const days = this.days();
    const corner = h("div", { cls: "ofs-sb-corner", text: `Resources (${this.board.visibleResources().length})` });
    const ruler = h("div", { cls: "ofs-sb-ruler", style: { width: `${width}px` } });
    if (this.scale === "hours") {
      const g = this.geometry();
      const step = tickStep(g.pxPerHour);
      const starts = dayStarts(days, this.board.zone);
      for (const [i, start] of starts.slice(0, -1).entries()) {
        // A day whose start is hidden is labelled where its shown time begins; a fully hidden day has no label.
        const gap = this.hidden.find((x) => start >= x.start && start < x.end);
        const at = gap ? gap.end : start;
        if (at >= starts[i + 1]) continue;
        ruler.append(h("div", { cls: "ofs-sb-daylabel", text: dayFormat.format(asDate(days[i])), style: { left: `${xOf(g, at) + 4}px` } }));
      }
      for (const t of hourTicks(days, this.board.zone, step)) {
        if (isHidden(this.hidden, t.at)) continue;
        ruler.append(h("div", { cls: `ofs-sb-tick${t.major ? " ofs-sb-major" : ""}`, style: { left: `${xOf(g, t.at)}px` } }, step >= 1440 ? "" : t.label));
      }
      for (const gap of this.innerGaps()) ruler.append(h("div", { cls: "ofs-sb-gaphead", style: { left: `${xOf(g, gap.start)}px` }, title: this.gapTitle(gap) }));
      const now = Date.now();
      const range = this.board.range();
      if (now >= range.start && now < range.end) ruler.append(h("div", { cls: "ofs-sb-nowmark", style: { left: `${xOf(g, now)}px` }, title: `Now, ${clock(now, this.board.zone)}` }));
    } else {
      const w = this.dayWidth();
      const today = this.board.today();
      days.forEach((d, i) => {
        const major = this.majorDay(days, i);
        ruler.append(h("div", { cls: `ofs-sb-daycol${major ? " ofs-sb-major" : ""}${d === today ? " ofs-sb-today" : ""}`, style: { left: `${i * w}px`, width: `${w}px` }, text: (major ? dayFormat : shortDayFormat).format(asDate(d)) }));
      });
    }
    return h("div", { cls: "ofs-sb-headrow", style: { width: `${NAME_W + width}px` } }, corner, ruler);
  }

  // ---------- Rows ----------

  /** Hidden stretches inside the range, where a gap marker shows that time was left out. */
  private innerGaps(): Interval[] {
    const range = this.board.range();
    return this.hidden.filter((x) => x.start > range.start && x.end < range.end);
  }

  private gapTitle(gap: Interval): string {
    return `Hidden: ${gapFormat.format(new Date(gap.start))} – ${gapFormat.format(new Date(gap.end))}, when none of the shown resources works`;
  }

  /** Draws the rows on screen (and a few around them), and asks the board to load them. */
  renderRows(): void {
    this.visible = this.board.displayRows();
    this.layoutRows();
    if (this.board.settings.hideNonWorking) {
      // Hiding needs every shown resource's working time, not only the rows on screen.
      this.board.needRows(this.visible.map((r) => r.resource.id));
      const anchor = this.leftEdge();
      if (this.updateHidden()) { this.render(); this.restoreLeftEdge(anchor); return; }
    }
    this.body.style.height = `${Math.max(this.rowH, this.totalH)}px`;
    const top = this.el.scrollTop;
    const first = Math.max(0, this.indexAt(top) - 3);
    const last = Math.min(this.visible.length, this.indexAt(top + this.el.clientHeight) + 4);
    const shown = this.visible.slice(first, last);
    this.board.needRows(shown.map((r) => r.resource.id));
    const frag = document.createDocumentFragment();
    shown.forEach((r, i) => frag.append(this.renderRow(r, first + i)));
    if (!this.visible.length) frag.append(h("div", { cls: "ofs-sb-empty", text: this.board.loading ? "Loading…" : this.board.find ? "No resource matches Find availability. Remove a chip to see more." : "No resources in this view." }));
    const now = Date.now();
    const range = this.board.range();
    if (this.scale === "hours" && now >= range.start && now < range.end) {
      frag.append(h("div", { cls: "ofs-sb-now", style: { left: `${NAME_W + xOf(this.geometry(), now)}px` }, title: `Now, ${clock(now, this.board.zone)}` }));
    }
    if (this.drag?.ghost && this.body.contains(this.drag.ghost)) frag.append(this.drag.ghost);
    this.body.replaceChildren(frag);
  }

  private renderRow(dr: DisplayRow, index: number): HTMLElement {
    const r = dr.resource;
    const crew = this.board.isCrew(r);
    const row = this.board.rows.get(r.id);
    const time = row?.loaded ? this.board.timeOf(r, row) : null;
    const range = this.board.range();
    const el = h("div", { cls: `ofs-sb-row${crew ? " ofs-sb-crewrow" : ""}${dr.memberOf ? " ofs-sb-memberrow" : ""}`, style: { top: `${this.tops[index]}px`, height: `${this.heights[index]}px`, width: `${NAME_W + this.width()}px` }, attrs: { role: "row", "data-resource": r.id } });

    // Name cell: name, type and categories, booked against working hours, and local time if different.
    // A crew's booked time is its bars (BL20.4).
    const booked = !row?.loaded ? 0 : crew ? this.board.barsOf(r.id).filter((b) => !isCanceled(this.status(b.bookings[0]))).reduce((s, b) => s + minutesIn(b, range), 0)
      : this.board.liveBookings(row).reduce((s, b) => s + minutesIn(b, range), 0);
    const working = time ? totalMinutes(time.available) : 0;
    let local: string | null = null;
    if (r.timeZoneCode != null && r.timeZoneCode !== this.board.zoneCode) {
      try { const z = ianaZone(r.timeZoneCode); local = `${z.split("/").pop()!.replace(/_/g, " ")} ${clock(Date.now(), z)}`; } catch { local = null; }
    }
    const name = h("button", { cls: "ofs-sb-resname", text: r.name, title: `Open ${r.name}`, attrs: { type: "button" }, on: { click: () => this.board.host.openRecord("ofs_bookableresource", r.id) } });
    // BL20.4: who is on a crew can change from day to day, so counts and memberships are per shown day.
    const crewDays = crew ? this.board.crewDays(r.id).filter((c) => c.end - c.start >= 12 * 3600000) : [];
    const counts = crewDays.map((c) => c.members.length);
    const lo = counts.length ? Math.min(...counts) : 0, hi = counts.length ? Math.max(...counts) : 0;
    const memberDays = dr.memberOf ? this.board.crewDays(dr.memberOf).map((c) => ({ ...c, me: c.members.find((m) => m.memberId === r.id) })) : [];
    // Counted days are the crew's days that are mostly on the board; a sliver from another time zone is drawn but not counted.
    const whole = memberDays.filter((c) => c.end - c.start >= 12 * 3600000);
    const onDays = whole.filter((c) => c.me);
    const leads = memberDays.some((c) => c.me?.leader);
    const offDays = memberDays.filter((c) => !c.me);
    const offWhole = whole.filter((c) => !c.me);
    const crewName = dr.memberOf ? this.board.resourceName(dr.memberOf) : "";
    const when = !offWhole.length ? "" : offWhole.length <= 2 ? ` · not ${offWhole.map((c) => dayFormat.format(asDate(c.day))).join(" or ")}` : ` · ${onDays.length} of ${whole.length} days`;
    const meta = crew ? `Crew · ${row?.loaded ? `${lo === hi ? lo : `${lo}–${hi}`} member${hi === 1 ? "" : "s"}` : "…"}`
      : dr.memberOf ? `${leads ? "Leader" : "Member"} of ${crewName}${when}` : [r.typeName, ...r.categories].filter(Boolean).join(" · ");
    const load = row?.loaded ? h("span", { cls: `ofs-sb-load${booked > working ? " ofs-sb-over" : ""}`, text: `${hours(booked)}/${hours(working)} h`, title: crew ? "Booked hours of the crew's jobs / hours when all its members work, in the shown period" : "Booked hours / working hours in the shown period" }) : h("span", { cls: "ofs-sb-load", text: "…" });
    const expanded = this.board.expandedCrews.has(r.id);
    const expand = crew ? h("button", { cls: "ofs-sb-expand", text: expanded ? "▾" : "▸", title: expanded ? "Hide the crew's members" : "Show the crew's members", attrs: { type: "button", "aria-expanded": String(expanded), "aria-label": `${expanded ? "Hide" : "Show"} the members of ${r.name}` }, on: { click: () => this.board.toggleCrew(r.id) } }) : null;
    const preference = this.board.find?.preferred.get(r.id);
    const heart = preference ? h("span", { cls: "ofs-sb-heart", text: "♥", title: preferenceText(preference), attrs: { role: "img", "aria-label": preferenceText(preference) } }) : null;
    el.append(h("div", { cls: "ofs-sb-name", attrs: { role: "rowheader" } },
      h("div", { cls: "ofs-sb-nameline" }, expand, leads ? h("span", { cls: "ofs-sb-leader", text: "★", title: "Leads the crew" }) : null, name, heart, load),
      h("div", { cls: "ofs-sb-meta", text: meta, title: meta }),
      local && !dr.memberOf ? h("div", { cls: "ofs-sb-local", text: local, title: "The resource's local time" }) : null));

    const track = h("div", { cls: "ofs-sb-track", style: { left: `${NAME_W}px`, width: `${this.width()}px` }, attrs: { role: "gridcell" } });
    // A member's row under an expanded crew shows their work but takes no new bookings (BL20.4).
    if (!dr.memberOf) {
      track.addEventListener("click", (ev) => this.onTrackClick(ev, r));
      track.addEventListener("pointerdown", (ev) => this.startMark(ev, r, index));
    } else track.title = `${r.name} on ${this.board.resourceName(dr.memberOf)}. Book ${r.name} on their own row, or the crew on its line.`;
    if (!row?.loaded) { track.classList.add("ofs-sb-loading"); el.append(track); return el; }
    if (crew) { if (this.scale === "hours") this.fillCrewHours(track, r, time?.available ?? null); else this.fillCrewDays(track, r, time?.available ?? null); }
    else if (this.scale === "hours") this.fillHours(track, r, row, time?.available ?? null, this.heights[index]); else this.fillDays(track, r, row, time?.available ?? null, this.heights[index]);
    // A member's row under an expanded crew is hatched on the days they aren't on that crew (BL20.4).
    for (const c of offDays) this.markOffCrew(track, c, crewName);
    el.append(track);
    return el;
  }

  private fillHours(track: HTMLElement, r: BoardResource, row: RowState, available: Interval[] | null, rowH: number): void {
    const g = this.geometry();
    const range = this.board.range();
    const box = (i: Interval, cls: string, title?: string) => h("div", { cls, title, style: { left: `${xOf(g, i.start)}px`, width: `${Math.max(1, xOf(g, i.end) - xOf(g, i.start))}px` } });
    // Outside working hours, closures and time off look the same, with no label (BL15.2).
    for (const off of subtractIntervals([range], available ?? [])) if (xOf(g, off.end) - xOf(g, off.start) >= 0.5) track.append(box(off, "ofs-sb-off"));
    for (const start of dayStarts(this.board.days(), this.board.zone).slice(1, -1)) if (!isHidden(this.hidden, start)) track.append(h("div", { cls: "ofs-sb-dayline", style: { left: `${xOf(g, start)}px` } }));
    for (const gap of this.innerGaps()) track.append(h("div", { cls: "ofs-sb-gap", style: { left: `${xOf(g, gap.start)}px` }, title: this.gapTitle(gap) }));
    for (const s of this.board.find?.slots.get(r.id) ?? []) track.append(box(s, "ofs-sb-slot", `Free ${clock(s.start, this.board.zone)}–${clock(s.end, this.board.zone)}`));
    const slot = this.board.slot;
    if (slot?.resourceId === r.id) track.append(h("div", { cls: "ofs-sb-slotmark", style: { left: `${xOf(g, slot.start)}px` }, title: `Selected: ${clock(slot.start, this.board.zone)}` }));

    const live = this.board.liveBookings(row);
    const shown = this.board.settings.showCanceled ? row.bookings : live;
    const { lane, count } = lanes(shown);
    const marks = overlaps(live);
    const laneH = (rowH - 6) / count;
    for (const b of shown) {
      const left = xOf(g, b.start);
      const width = Math.max(6, xOf(g, b.end) - left);
      const top = 3 + (lane.get(b.id) ?? 0) * laneH;
      const card = this.card(b, { left, top, width, height: laneH - 2 });
      const rel = (i: Interval, cls: string) => h("div", { cls, style: { left: `${xOf(g, i.start) - left}px`, width: `${Math.max(2, xOf(g, i.end) - xOf(g, i.start))}px` } });
      for (const o of marks.get(b.id) ?? []) card.prepend(rel(o, "ofs-sb-mark-overlap"));
      if (available && !isCanceled(this.status(b))) for (const o of outsideHours(b, available)) card.prepend(rel(o, "ofs-sb-mark-outside"));
      track.append(card);
    }
  }

  private fillDays(track: HTMLElement, r: BoardResource, row: RowState, available: Interval[] | null, rowH: number): void {
    const days = this.days();
    const w = this.dayWidth();
    const live = this.board.liveBookings(row);
    const shown = (this.board.settings.showCanceled ? row.bookings : live).slice().sort((a, b) => a.start - b.start);
    const maxChips = Math.max(1, Math.floor((rowH - 20) / 17));
    days.forEach((d, i) => {
      const dayRange = { start: this.board.at(d, 0), end: this.board.at(addDays(d, 1), 0) };
      const works = available ? available.some((a) => a.start < dayRange.end && a.end > dayRange.start) : false;
      const cell = h("div", { cls: `ofs-sb-daycell${works ? "" : " ofs-sb-off"}${this.majorDay(days, i) ? " ofs-sb-major" : ""}`, style: { left: `${i * w}px`, width: `${w}px` } });
      const todays = shown.filter((b) => localDate(b.start, this.board.zone) === d);
      const bookedMin = live.reduce((s, b) => s + minutesIn(b, dayRange), 0);
      if (bookedMin) cell.append(h("div", { cls: "ofs-sb-dayhours", text: `${hours(bookedMin)} h`, title: "Booked hours this day" }));
      const marks = overlaps(live);
      for (const b of todays.slice(0, maxChips)) {
        const chip = this.card(b, null);
        if (marks.has(b.id)) chip.classList.add("ofs-sb-has-overlap");
        if (available && !isCanceled(this.status(b)) && outsideHours(b, available).length) chip.classList.add("ofs-sb-has-outside");
        cell.append(chip);
      }
      if (todays.length > maxChips) cell.append(h("div", { cls: "ofs-sb-more", text: `+${todays.length - maxChips} more`, title: todays.slice(maxChips).map((b) => this.tooltip(b)).join("\n\n") }));
      track.append(cell);
    });
  }

  /** BL20.4: hatches a day on a member's row when they aren't on the crew that day. Clicks and drops pass through. */
  private markOffCrew(track: HTMLElement, c: { day: DateKey; start: number; end: number }, crewName: string): void {
    const title = `Not on ${crewName} on ${dayFormat.format(asDate(c.day))}`;
    if (this.scale === "hours") {
      const g = this.geometry();
      const left = xOf(g, c.start), right = xOf(g, c.end);
      if (right - left >= 1) track.append(h("div", { cls: "ofs-sb-offcrew", title, style: { left: `${left}px`, width: `${right - left}px` } }, h("span", { text: `Not on ${crewName}` })));
      return;
    }
    const i = this.days().indexOf(c.day);
    if (i < 0) return;
    const w = this.dayWidth();
    track.append(h("div", { cls: "ofs-sb-offcrew", title, style: { left: `${i * w}px`, width: `${w}px` } }, h("span", { text: `Not on ${crewName}` })));
  }

  /** BL20.4: a crew bar drawn as one card, standing for its members' bookings. */
  private barBooking(bar: CrewBar<BoardBooking>): BoardBooking {
    return { ...bar.bookings[0], id: bar.id, resourceId: bar.crewId, start: bar.start, end: bar.end, duration: Math.round((bar.end - bar.start) / MINUTE) };
  }

  /** The background a crew's row shares with any row: shading outside its working time, day lines, gaps and free slots. */
  private fillBackground(track: HTMLElement, r: BoardResource, available: Interval[] | null): void {
    const g = this.geometry();
    const range = this.board.range();
    const box = (i: Interval, cls: string, title?: string) => h("div", { cls, title, style: { left: `${xOf(g, i.start)}px`, width: `${Math.max(1, xOf(g, i.end) - xOf(g, i.start))}px` } });
    for (const off of subtractIntervals([range], available ?? [])) if (xOf(g, off.end) - xOf(g, off.start) >= 0.5) track.append(box(off, "ofs-sb-off"));
    for (const start of dayStarts(this.board.days(), this.board.zone).slice(1, -1)) if (!isHidden(this.hidden, start)) track.append(h("div", { cls: "ofs-sb-dayline", style: { left: `${xOf(g, start)}px` } }));
    for (const gap of this.innerGaps()) track.append(h("div", { cls: "ofs-sb-gap", style: { left: `${xOf(g, gap.start)}px` }, title: this.gapTitle(gap) }));
    for (const s of this.board.find?.slots.get(r.id) ?? []) track.append(box(s, "ofs-sb-slot", `Free ${clock(s.start, this.board.zone)}–${clock(s.end, this.board.zone)}`));
    const slot = this.board.slot;
    if (slot?.resourceId === r.id) track.append(h("div", { cls: "ofs-sb-slotmark", style: { left: `${xOf(g, slot.start)}px` }, title: `Selected: ${clock(slot.start, this.board.zone)}` }));
  }

  private fillCrewHours(track: HTMLElement, r: BoardResource, available: Interval[] | null): void {
    this.fillBackground(track, r, available);
    const g = this.geometry();
    const bars = this.board.barsOf(r.id);
    const { lane, count } = lanes(bars);
    const laneH = (this.rowH - 6) / count;
    for (const bar of bars) {
      const left = xOf(g, bar.start);
      const width = Math.max(6, xOf(g, bar.end) - left);
      track.append(this.card(this.barBooking(bar), { left, top: 3 + (lane.get(bar.id) ?? 0) * laneH, width, height: laneH - 2 }, bar));
    }
  }

  private fillCrewDays(track: HTMLElement, r: BoardResource, available: Interval[] | null): void {
    const days = this.days();
    const w = this.dayWidth();
    const bars = this.board.barsOf(r.id);
    const maxChips = Math.max(1, Math.floor((this.rowH - 20) / 17));
    days.forEach((d, i) => {
      const dayRange = { start: this.board.at(d, 0), end: this.board.at(addDays(d, 1), 0) };
      const works = available ? available.some((a) => a.start < dayRange.end && a.end > dayRange.start) : false;
      const cell = h("div", { cls: `ofs-sb-daycell${works ? "" : " ofs-sb-off"}${this.majorDay(days, i) ? " ofs-sb-major" : ""}`, style: { left: `${i * w}px`, width: `${w}px` } });
      const todays = bars.filter((b) => localDate(b.start, this.board.zone) === d);
      for (const bar of todays.slice(0, maxChips)) cell.append(this.card(this.barBooking(bar), null, bar));
      if (todays.length > maxChips) cell.append(h("div", { cls: "ofs-sb-more", text: `+${todays.length - maxChips} more` }));
      track.append(cell);
    });
  }

  private status(b: BoardBooking) { return b.statusId ? this.board.statuses.get(b.statusId) : undefined; }

  /** A booking card: status colour fill, priority stripe, the card view's columns (BL15.3). With a bar, a crew's job (BL20.4). */
  private card(b: BoardBooking, pos: { left: number; top: number; width: number; height: number } | null, bar?: CrewBar<BoardBooking>): HTMLElement {
    const status = this.status(b);
    const color = status?.color ?? "#605e5c";
    const canceled = isCanceled(status);
    const selected = this.board.selectedBookings.has(b.id);
    const pending = b.id.startsWith("pending:") || !!bar?.bookings.some((x) => x.id.startsWith("pending:"));
    const tip = bar ? this.barTooltip(bar) : this.tooltip(b);
    const card = h("div", {
      cls: `ofs-sb-card${pos ? "" : " ofs-sb-chip"}${canceled ? " ofs-sb-canceled" : ""}${selected ? " ofs-sb-selected" : ""}${pending ? " ofs-sb-pending" : ""}${bar ? " ofs-sb-crewbar" : b.crewId ? " ofs-sb-ofcrew" : ""}`,
      title: tip,
      attrs: { role: "button", tabindex: "0", "aria-label": tip.replace(/\n/g, ", "), "data-booking": b.id },
      style: { background: color, color: textOn(color), borderLeftColor: b.priorityColor ?? color, ...(pos ? { left: `${pos.left}px`, top: `${pos.top}px`, width: `${pos.width}px`, height: `${pos.height}px` } : {}) },
    });
    const fields = b.fields.filter((f) => f.value);
    const title = (bar ? `👥 ${bar.bookings.length} · ` : "") + (fields[0]?.value || b.workOrderName || b.name || "Booking");
    if (pos) {
      card.append(h("div", { cls: "ofs-sb-cardtitle", text: title }));
      const lines = Math.max(0, Math.floor((pos.height - 16) / 13));
      for (const f of fields.slice(1, 1 + lines)) card.append(h("div", { cls: "ofs-sb-cardline", text: f.value }));
      if (!canceled) card.append(h("div", { cls: "ofs-sb-resize ofs-sb-resize-start", attrs: { "aria-hidden": "true" } }), h("div", { cls: "ofs-sb-resize", attrs: { "aria-hidden": "true" } }));
    } else {
      card.append(h("span", { cls: "ofs-sb-chiptime", text: clock(b.start, this.board.zone) }), " ", title);
    }
    if (pending) return card; // nothing to open or move until it is saved
    card.addEventListener("pointerdown", (ev) => this.startBookingDrag(ev, b));
    if (bar) {
      // A crew bar opens its work order; right-click changes every booking in it (BL20.5).
      card.addEventListener("click", (ev) => { ev.stopPropagation(); if (!this.suppressClick && b.workOrderId) this.board.host.openRecord("ofs_workorder", b.workOrderId); });
      card.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); this.hooks.openCrewMenu(ev, bar); });
      card.addEventListener("keydown", (ev) => { if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) { ev.preventDefault(); const rr = card.getBoundingClientRect(); this.hooks.openCrewMenu(new MouseEvent("contextmenu", { clientX: rr.left + 8, clientY: rr.bottom }), bar); } });
      return card;
    }
    card.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this.suppressClick) return;
      if (ev.ctrlKey || ev.metaKey) this.board.toggleBooking(b.id); else this.board.host.openRecord("ofs_bookableresourcebooking", b.id);
    });
    card.addEventListener("keydown", (ev) => { if (ev.key === "Enter") this.board.host.openRecord("ofs_bookableresourcebooking", b.id); if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) { ev.preventDefault(); const r = card.getBoundingClientRect(); this.hooks.openMenu(new MouseEvent("contextmenu", { clientX: r.left + 8, clientY: r.bottom }), b); } });
    card.addEventListener("contextmenu", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      // On a Mac, Ctrl-click arrives as a context menu with the main button: it selects, as Ctrl-click does elsewhere (BL15.7).
      if (ev.ctrlKey && ev.button === 0) { this.board.toggleBooking(b.id); return; }
      this.hooks.openMenu(ev, b);
    });
    return card;
  }

  /** A crew bar's tooltip: the job, its time, and each member with their own times and status (BL20.4). */
  private barTooltip(bar: CrewBar<BoardBooking>): string {
    const z = this.board.zone;
    const first = bar.bookings[0];
    const lines = first.fields.filter((f) => f.value).map((f) => `${f.label}: ${f.value}`);
    lines.push(`${clock(bar.start, z)}–${clock(bar.end, z)} · ${this.board.resourceName(bar.crewId)}`);
    for (const b of bar.bookings) lines.push(`  ${this.board.resourceName(b.resourceId)}: ${clock(b.start, z)}–${clock(b.end, z)}${this.status(b) ? `, ${this.status(b)!.name}` : ""}`);
    lines.push("Drag to change everyone's booking. Right-click for Update members.");
    return lines.join("\n");
  }

  private tooltip(b: BoardBooking): string {
    const z = this.board.zone;
    const status = this.status(b);
    const lines = b.fields.filter((f) => f.value).map((f) => `${f.label}: ${f.value}`);
    lines.push(`${clock(b.start, z)}–${clock(b.end, z)} (${Math.round((b.end - b.start) / MINUTE)} min)`);
    if (status) lines.push(`Status: ${status.name}`);
    if (b.crewId) lines.push(`Crew: ${this.board.resourceName(b.crewId)}`);
    const row = this.board.rows.get(b.resourceId);
    if (row && !isCanceled(status)) {
      if (overlaps(this.board.liveBookings(row)).has(b.id)) lines.push("Overlaps another booking");
      const res = this.board.resourceById(b.resourceId);
      const time = res ? this.board.timeOf(res, row) : null;
      if (time && outsideHours(b, time.available).length) lines.push("Partly outside working hours");
    }
    return lines.join("\n");
  }

  // ---------- Clicks, drags and zoom ----------

  /** A click picks a resource and time for Book (BL15.9); a second click on the same spot opens the Book dialog (BL15.16). */
  private onTrackClick(ev: MouseEvent, r: BoardResource): void {
    if (this.suppressClick || (ev.target as HTMLElement).closest(".ofs-sb-card")) return;
    const t = this.pointToTime(ev.clientX, r.id);
    if (t === null) return;
    const last = this.lastClick;
    const now = Date.now();
    if (last && last.resourceId === r.id && now - last.at < 450 && Math.abs(last.x - ev.clientX) < 8) {
      this.lastClick = null;
      this.hooks.openBook(r.id, t, null);
      return;
    }
    this.lastClick = { at: now, resourceId: r.id, x: ev.clientX };
    this.board.selectSlot(r.id, t);
  }

  /** Hours scale: pressing on empty time and dragging marks a stretch for the Book dialog (BL15.16). */
  private startMark(ev: PointerEvent, r: BoardResource, row: number): void {
    if (ev.button !== 0 || this.scale !== "hours" || this.drag || (ev.target as HTMLElement).closest(".ofs-sb-card")) return;
    const t = this.pointToTime(ev.clientX, r.id);
    if (t === null) return;
    this.cancelDrag();
    this.drag = { kind: "mark", resourceId: r.id, anchor: t, row, x0: ev.clientX, y0: ev.clientY, started: false, offset: 0, duration: 0, target: null };
  }

  /** The index of the timeline row an element is in. */
  private rowIndexOf(el: HTMLElement): number | undefined {
    const top = parseFloat(el.closest<HTMLElement>(".ofs-sb-row")?.style.top ?? "");
    if (!Number.isFinite(top)) return undefined;
    const i = this.tops.indexOf(top);
    return i >= 0 ? i : this.indexAt(top + 1);
  }

  /** The time or day at the left edge, so it stays there when hidden time changes. */
  private leftEdge(): { at: number } | { day: DateKey } | null {
    if (this.scale === "hours") return { at: instantAt(this.geometry(), this.el.scrollLeft) };
    const day = this.days()[Math.floor(this.el.scrollLeft / this.dayWidth())];
    return day ? { day } : null;
  }

  private restoreLeftEdge(edge: { at: number } | { day: DateKey } | null): void {
    if (!edge) return;
    if ("at" in edge) { this.el.scrollLeft = Math.max(0, xOf(this.geometry(), edge.at)); return; }
    // The day itself, or the next shown day if it is now hidden.
    const days = this.days();
    const i = days.findIndex((d) => d >= edge.day);
    this.el.scrollLeft = Math.max(0, (i < 0 ? days.length - 1 : i) * this.dayWidth());
  }

  /** The time under a point on a track: snapped to 15 minutes, or the first working time of the day in the Days scale. */
  private pointToTime(clientX: number, resourceId: string): number | null {
    const x = clientX - this.body.getBoundingClientRect().left - NAME_W;
    if (x < 0) return null;
    if (this.scale === "hours") return snap(instantAt(this.geometry(), x));
    const day = this.days()[Math.floor(x / this.dayWidth())];
    return day ? this.firstWorkingTime(resourceId, day) : null;
  }

  private firstWorkingTime(resourceId: string, day: DateKey): number {
    const dayStart = this.board.at(day, 0);
    const dayEnd = this.board.at(addDays(day, 1), 0);
    const res = this.board.resourceById(resourceId);
    const row = this.board.rows.get(resourceId);
    const time = res && row ? this.board.timeOf(res, row) : null;
    const first = (time?.free ?? time?.available ?? []).find((i) => i.end > dayStart && i.start < dayEnd);
    return first ? snap(Math.max(first.start, dayStart)) : this.board.at(day, 8 * 60);
  }

  private startBookingDrag(ev: PointerEvent, b: BoardBooking): void {
    if (ev.button !== 0 || ev.ctrlKey || ev.metaKey) return;
    if (isCanceled(this.status(b))) return;
    const handle = (ev.target as HTMLElement).classList;
    const resize = handle.contains("ofs-sb-resize-start") ? "resize-start" : handle.contains("ofs-sb-resize") ? "resize" : null;
    this.cancelDrag();
    const pointer = this.scale === "hours" ? instantAt(this.geometry(), ev.clientX - this.body.getBoundingClientRect().left - NAME_W) : b.start;
    this.drag = { kind: resize ?? "move", bookingId: b.id, row: this.rowIndexOf(ev.target as HTMLElement), x0: ev.clientX, y0: ev.clientY, started: false, offset: pointer - b.start, duration: b.end - b.start, origin: { start: b.start, end: b.end, resourceId: b.resourceId }, target: null };
  }

  /** Called by the requirement pane when a requirement row is pressed (BL15.5). */
  beginCreate(ev: PointerEvent, requirementId: string): void {
    if (ev.button !== 0) return;
    const req = this.board.requirementById(requirementId);
    if (!req) return;
    this.cancelDrag();
    this.drag = { kind: "create", requirementId, x0: ev.clientX, y0: ev.clientY, started: false, offset: 0, duration: this.board.bookingMinutes(req) * MINUTE, target: null };
  }

  private onMove = (ev: PointerEvent): void => {
    const d = this.drag;
    if (!d) return;
    if (!d.started) {
      if (Math.abs(ev.clientX - d.x0) + Math.abs(ev.clientY - d.y0) < 5) return;
      d.started = true;
      this.board.busy++;
      d.ghost = h("div", { cls: "ofs-sb-ghost" });
      document.body.classList.add("ofs-sb-dragging");
      // While a requirement is dragged, the rows under expanded crews show that they take no new booking.
      if (d.kind === "create") this.el.classList.add("ofs-sb-req-dragging");
    }
    ev.preventDefault();
    this.autoScroll(ev);
    d.target = d.kind === "mark" ? this.markAt(ev.clientX, d) : this.targetAt(ev.clientX, ev.clientY, d);
    const ghost = d.ghost!;
    if (d.target) {
      // The ghost sits on the row under the pointer: a crew member can also have a row of their own higher up.
      const idx = d.target.row;
      const z = this.board.zone;
      ghost.className = `ofs-sb-ghost${d.kind === "mark" ? " ofs-sb-marking" : ""}${d.target.blocked ? " ofs-sb-blocked" : ""}`;
      ghost.textContent = d.target.blocked ?? `${clock(d.target.start, z)}–${clock(d.target.end, z)} · ${this.board.resourceName(d.target.resourceId)}`;
      if (this.scale === "hours") {
        const g = this.geometry();
        Object.assign(ghost.style, { position: "absolute", left: `${NAME_W + xOf(g, d.target.start)}px`, top: `${(this.tops[idx] ?? 0) + 2}px`, width: `${Math.max(40, xOf(g, d.target.end) - xOf(g, d.target.start))}px`, height: `${(this.heights[idx] ?? this.rowH) - 4}px` });
      } else {
        const w = this.dayWidth();
        const dayIdx = this.days().indexOf(localDate(d.target.start, this.board.zone));
        Object.assign(ghost.style, { position: "absolute", left: `${NAME_W + dayIdx * w}px`, top: `${(this.tops[idx] ?? 0) + 2}px`, width: `${w}px`, height: `${(this.heights[idx] ?? this.rowH) - 4}px` });
      }
      if (ghost.parentElement !== this.body) this.body.append(ghost);
    } else {
      const req = d.requirementId ? this.board.requirements.find((r) => r.id === d.requirementId) : null;
      ghost.className = "ofs-sb-ghost ofs-sb-floating";
      ghost.textContent = req ? `${req.workOrderName || req.name} · ${Math.round(d.duration / MINUTE)} min` : "Drop on a resource";
      Object.assign(ghost.style, { position: "fixed", left: `${ev.clientX + 12}px`, top: `${ev.clientY + 12}px`, width: "auto", height: "auto" });
      if (ghost.parentElement !== document.body) document.body.append(ghost);
    }
  };

  /** Marking stays on its own row: from where the drag began to the pointer, at least 15 minutes. */
  private markAt(clientX: number, d: Drag): Drag["target"] {
    const x = clientX - this.body.getBoundingClientRect().left - NAME_W;
    const t = snap(instantAt(this.geometry(), Math.max(0, x)));
    const a = d.anchor!;
    const start = Math.min(a, t), end = Math.max(a, t);
    return { resourceId: d.resourceId!, start, end: end > start ? end : start + 15 * MINUTE, row: d.row ?? 0 };
  }

  private targetAt(clientX: number, clientY: number, d: Drag): Drag["target"] {
    const view = this.el.getBoundingClientRect();
    if (clientX < view.left || clientX > view.right || clientY < view.top + this.head.offsetHeight || clientY > view.bottom) return null;
    const body = this.body.getBoundingClientRect();
    const idx = this.indexAt(clientY - body.top);
    const row = Math.min(this.visible.length - 1, Math.max(0, idx));
    const res = this.visible[row]?.resource;
    if (!res) return null;
    const x = clientX - body.left - NAME_W;
    if (this.scale === "hours") {
      const t = instantAt(this.geometry(), x);
      const own = d.row ?? row;
      if (d.kind === "resize") {
        const end = Math.max(d.origin!.start + 15 * MINUTE, snap(t));
        return { resourceId: d.origin!.resourceId, start: d.origin!.start, end, row: own };
      }
      if (d.kind === "resize-start") {
        const start = Math.min(d.origin!.end - 15 * MINUTE, snap(t));
        return { resourceId: d.origin!.resourceId, start, end: d.origin!.end, row: own };
      }
      const start = snap(t - d.offset);
      return this.allowed(d, { resourceId: res.id, start, end: start + d.duration, row });
    }
    const day = this.days()[Math.floor(Math.max(0, x) / this.dayWidth())];
    if (!day || d.kind === "resize" || d.kind === "resize-start") return null;
    const start = d.kind === "move" ? this.board.at(day, this.board.minutesOfDay(d.origin!.start)) : this.firstWorkingTime(res.id, day);
    return this.allowed(d, { resourceId: res.id, start, end: start + d.duration, row });
  }

  /**
   * BL20.5, BL20.6: one person's booking can't go onto a crew's line (a crew is booked from the requirement
   * list), and a crew's job only goes to a crew's line. The ghost says so while dragging; letting go there does nothing.
   */
  private allowed(d: Drag, t: NonNullable<Drag["target"]>): Drag["target"] {
    const member = this.visible[t.row];
    if (d.kind === "create" && member?.memberOf) {
      return { ...t, blocked: `No booking here: book ${member.resource.name} on their own row, or ${this.board.resourceName(member.memberOf)} on its line` };
    }
    if (d.kind !== "move" || !d.bookingId) return t;
    const crew = this.board.isCrew(t.resourceId);
    if (isBarId(d.bookingId)) return crew ? t : { ...t, blocked: "A crew's job can only go to a crew. Drag a person's own booking to change only them." };
    if (crew && t.resourceId !== d.origin!.resourceId) return { ...t, blocked: "Not on a crew's line: book a crew by dragging a requirement onto it" };
    return t;
  }

  private autoScroll(ev: PointerEvent): void {
    const r = this.el.getBoundingClientRect();
    const edge = 36;
    if (ev.clientX > r.right - edge && ev.clientX < r.right + 4) this.el.scrollLeft += 24;
    else if (ev.clientX < r.left + NAME_W + edge && ev.clientX > r.left + NAME_W - 4) this.el.scrollLeft -= 24;
    if (ev.clientY > r.bottom - edge && ev.clientY < r.bottom + 4) this.el.scrollTop += 16;
    else if (ev.clientY < r.top + this.head.offsetHeight + edge && ev.clientY > r.top) this.el.scrollTop -= 16;
  }

  private onUp = (): void => {
    const d = this.drag;
    this.drag = null;
    if (!d?.started) return;
    d.ghost?.remove();
    document.body.classList.remove("ofs-sb-dragging");
    this.el.classList.remove("ofs-sb-req-dragging");
    this.board.busy--;
    this.suppressClick = true;
    window.setTimeout(() => { this.suppressClick = false; }, 0);
    const t = d.target;
    if (!t) return;
    if (t.blocked) { this.renderRows(); return; }
    if (d.kind === "create") void this.board.dropRequirement(d.requirementId!, t.resourceId, t.start);
    else if (d.kind === "mark") this.hooks.openBook(t.resourceId, t.start, t.end);
    else if (isBarId(d.bookingId!)) {
      // BL20.5: a crew bar changes on its own row, or goes to another crew after a confirmation.
      if (t.resourceId === d.origin!.resourceId) void this.board.moveCrewBar(d.bookingId!, t.start, t.end);
      else if (this.board.isCrew(t.resourceId)) this.hooks.handOver(d.bookingId!, t.resourceId, t.start, t.end);
      else { this.board.say("A crew's job can go to another crew. To change one person, drag their own booking on their row.", true); this.renderRows(); }
    }
    else void this.board.moveBooking(d.bookingId!, t.start, t.end, t.resourceId);
  };

  private onKey = (ev: KeyboardEvent): void => {
    if (ev.key === "Escape") this.cancelDrag();
  };

  /**
   * Ends a drag without doing anything: Escape, the browser taking the pointer away, the window losing focus
   * (the button was let go outside it), or a new drag starting while an old one never ended.
   */
  private cancelDrag = (): void => {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.ghost?.remove();
    document.body.classList.remove("ofs-sb-dragging");
    this.el.classList.remove("ofs-sb-req-dragging");
    if (d.started) this.board.busy--;
  };

  /** Ctrl+scroll zooms the Hours scale around the pointer, as in Field Service. */
  private onWheel(ev: WheelEvent): void {
    if (!ev.ctrlKey || this.scale !== "hours") return;
    ev.preventDefault();
    const rect = this.el.getBoundingClientRect();
    const px = ev.clientX - rect.left - NAME_W;
    const at = instantAt(this.geometry(), this.el.scrollLeft + px);
    this.board.setZoom(this.board.settings.pxPerHour * (ev.deltaY < 0 ? 1.15 : 1 / 1.15));
    this.onZoom?.();
    this.render();
    this.el.scrollLeft = Math.max(0, xOf(this.geometry(), at) - px);
  }

  /** Set by the toolbar so the zoom slider follows Ctrl+scroll. */
  onZoom: (() => void) | null = null;

  /** Keeps the time at the middle of the screen in place when the zoom slider moves. */
  zoomTo(pxPerHour: number): void {
    const mid = (this.el.clientWidth - NAME_W) / 2;
    const at = instantAt(this.geometry(), this.el.scrollLeft + mid);
    this.board.setZoom(pxPerHour);
    this.render();
    this.el.scrollLeft = Math.max(0, xOf(this.geometry(), at) - mid);
  }
}
