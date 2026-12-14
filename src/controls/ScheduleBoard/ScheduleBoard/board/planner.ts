// The crew planner (BL20.8, crews design): a week of crews and their members. People are chips that are
// dragged between crews, onto a crew's name for the whole week, or back to "Not on a crew". It shows a
// person on two crews the same day, time off and closures, and each crew's members and booked jobs per
// day. It writes the membership rows itself; changing members doesn't change bookings already made.

import type { Board } from "./board";
import { button, h, iconButton } from "./dom";
import { addDays, dayNumber, localDate, localToInstant, resourceTime, type DateKey, type Interval, type ResourceTime } from "../../../shared/availability";
import { daysFrom, rangeOf, type BoardResource } from "../../../shared/board";
import {
  applyOps, assignOps, crewBars, covers, doubleBooked, membersOn, removeOps, CREW_TYPE, type Membership, type MembershipOp,
} from "../../../shared/crews";

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const rangeFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (d: DateKey) => new Date(dayNumber(d) * 86400000);

/** What a person has on a day: not working, time off or a closure (with its name). */
interface DayNote { works: boolean; away: string | null }
interface Drag { memberId: string; fromCrew: string | null; day: DateKey | null; x0: number; y0: number; started: boolean; ghost: HTMLElement | null; over: HTMLElement | null }

export class CrewPlanner {
  readonly el = h("section", { cls: "ofs-cp", attrs: { "aria-label": "Crew planner" } });
  private weekStart: DateKey;
  private crews: BoardResource[] = [];
  private people: BoardResource[] = [];
  private memberships: Membership[] = [];
  private times = new Map<string, ResourceTime>();
  /** People with no work hours at all, such as equipment: always available on a crew (BL20.7). */
  private alwaysOn = new Set<string>();
  private jobs = new Map<string, number>();
  private loadedWeek = "";
  private loading = false;
  private saving = false;
  private error: string | null = null;
  private drag: Drag | null = null;

  constructor(private board: Board) {
    this.weekStart = this.startOfWeek(board.today());
  }

  private startOfWeek(d: DateKey): DateKey {
    const wd = new Date(dayNumber(d) * 86400000).getUTCDay();
    return addDays(d, -((wd - this.board.host.firstDayOfWeek + 7) % 7));
  }

  private days(): DateKey[] { return daysFrom(this.weekStart, 7); }

  /** Weekdays always; a weekend day when someone works then. */
  private shownDays(): DateKey[] {
    return this.days().filter((d) => {
      const wd = asDate(d).getUTCDay();
      return (wd !== 0 && wd !== 6) || this.people.some((p) => this.note(p.id, d).works);
    });
  }

  /** Called when the planner is drawn: loads the week once the page has its time zone and card view, then draws. */
  show(): void {
    if (!this.board.loading && this.loadedWeek !== this.weekStart && !this.loading) void this.load();
    this.render();
  }

  private async load(): Promise<void> {
    this.loading = true;
    this.error = null;
    this.render();
    const week = this.weekStart;
    try {
      const days = this.days();
      const d = this.board.data;
      const [crews, people, memberships] = await Promise.all([
        d.activeResources(true, CREW_TYPE), d.activeResources(false, CREW_TYPE), d.memberships(null, days[0], days[6]),
      ]);
      const range = rangeOf(days, this.board.zone);
      const [availability, bookings] = await Promise.all([
        d.availability(people.map((p) => ({ id: p.id, timeZoneCode: p.timeZoneCode })), range),
        crews.length && this.board.card ? d.bookings(this.board.card, crews.map((c) => c.id), range, "ofs_crew") : Promise.resolve([]),
      ]);
      if (week !== this.weekStart) return; // the week changed meanwhile
      this.times = new Map();
      this.alwaysOn = new Set();
      for (const p of people) {
        const data = availability.get(p.id);
        if (!data || p.timeZoneCode == null) continue;
        if (!data.assignments.length) this.alwaysOn.add(p.id);
        try { this.times.set(p.id, resourceTime({ ...data, timeZoneCode: p.timeZoneCode }, range)); } catch { /* unknown time zone */ }
      }
      this.jobs = new Map();
      const live = this.board.liveBookings({ bookings, data: null, loaded: true });
      for (const c of crews) for (const bar of crewBars(live, c.id)) {
        const key = `${c.id}|${localDate(bar.start, this.board.zone)}`;
        this.jobs.set(key, (this.jobs.get(key) ?? 0) + 1);
      }
      Object.assign(this, { crews, people, memberships });
      this.loadedWeek = week;
    } catch (e) {
      this.error = `The crew planner couldn't load: ${(e as Error).message}`;
    } finally { this.loading = false; }
    this.render();
  }

  private move(weeks: number | null): void {
    this.weekStart = weeks === null ? this.startOfWeek(this.board.today()) : addDays(this.weekStart, weeks * 7);
    void this.load();
  }

  /** A person's day in the planner: working at all, and any time off or closure. */
  private note(personId: string, day: DateKey): DayNote {
    const t = this.times.get(personId);
    if (!t) return { works: false, away: null };
    const span: Interval = { start: localToInstant(day, 0, this.board.zone), end: localToInstant(addDays(day, 1), 0, this.board.zone) };
    const hits = (list: Interval[]) => list.some((i) => i.start < span.end && i.end > span.start);
    const off = t.timeOff.find((i) => i.start < span.end && i.end > span.start);
    const closed = t.closures.find((i) => i.start < span.end && i.end > span.start);
    return { works: this.alwaysOn.has(personId) || hits(t.available), away: off ? `Time off: ${off.label}` : closed ? `Closed: ${closed.label}` : null };
  }

  private name(id: string): string { return this.people.find((p) => p.id === id)?.name ?? this.memberships.find((m) => m.memberId === id)?.memberName ?? "Someone"; }

  render(): void {
    const days = this.shownDays();
    const label = `${rangeFormat.format(asDate(this.weekStart))} – ${rangeFormat.format(asDate(addDays(this.weekStart, 6)))}`;
    const head = h("div", { cls: "ofs-cp-head" },
      h("span", { cls: "ofs-cp-title", text: "Crew planner" }),
      h("div", { cls: "ofs-sb-seg", attrs: { role: "group", "aria-label": "Week" } },
        iconButton("left", "Previous week", () => this.move(-1)), button("This week", () => this.move(null)), iconButton("right", "Next week", () => this.move(1))),
      h("span", { cls: "ofs-sb-strong", text: label }),
      h("span", { cls: "ofs-sb-spacer" }),
      h("span", { cls: "ofs-sb-muted ofs-cp-note", text: "Changing members doesn't change bookings already made: use Update members on the crew's job on the board." }),
      iconButton("refresh", "Reload the week", () => void this.load()));
    const body: HTMLElement[] = [];
    if (this.error) body.push(h("div", { cls: "ofs-sb-error", text: this.error }));
    if ((this.loading || this.board.loading) && !this.loadedWeek) body.push(h("div", { cls: "ofs-sb-empty", text: "Loading…" }));
    else if (!this.crews.length) body.push(h("div", { cls: "ofs-sb-empty", text: "There are no crews yet. A crew is a bookable resource of type Crew: create one under Resources, then plan its members here." }));
    else body.push(this.grid(days));
    this.el.replaceChildren(head, ...body);
    this.el.classList.toggle("ofs-cp-busy", this.loading || this.saving);
  }

  private grid(days: DateKey[]): HTMLElement {
    const grid = h("div", { cls: "ofs-cp-grid", attrs: { role: "grid", "aria-label": "Crews by day" }, style: { gridTemplateColumns: `200px repeat(${days.length}, minmax(130px, 1fr))` } });
    const today = this.board.today();
    grid.append(h("div", { cls: "ofs-cp-corner", text: `Crews (${this.crews.length})` }),
      ...days.map((d) => h("div", { cls: `ofs-cp-day${d === today ? " ofs-sb-today" : ""}`, text: dayFormat.format(asDate(d)) })));
    const doubles = new Map(days.map((d) => [d, doubleBooked(this.memberships, d)]));
    for (const c of this.crews) {
      const nameCell = h("div", { cls: "ofs-cp-crew", title: `Drop a person here to put them on ${c.name} for the whole week` },
        h("button", { cls: "ofs-sb-resname", text: c.name, attrs: { type: "button" }, on: { click: () => this.board.host.openRecord("ofs_bookableresource", c.id) } }));
      this.dropTarget(nameCell, c.id, null);
      grid.append(nameCell);
      for (const d of days) {
        const members = membersOn(this.memberships, c.id, d);
        const jobs = this.jobs.get(`${c.id}|${d}`) ?? 0;
        const cell = h("div", { cls: "ofs-cp-cell", attrs: { role: "gridcell", "aria-label": `${c.name}, ${dayFormat.format(asDate(d))}` } },
          h("div", { cls: "ofs-cp-chips" }, ...members.map((m) => this.chip(m.memberId, c.id, d, m.leader, doubles.get(d)!.has(m.memberId)))),
          h("div", { cls: "ofs-cp-count", text: `${members.length}${jobs ? ` · ${jobs} job${jobs === 1 ? "" : "s"}` : ""}`, title: jobs ? `${jobs} of ${c.name}'s jobs are booked this day. Bookings already made keep their members.` : `${members.length} on the crew` }));
        if (jobs) cell.classList.add("ofs-cp-hasjobs");
        this.dropTarget(cell, c.id, d);
        grid.append(cell);
      }
    }
    // People who are on no crew that day.
    const free = h("div", { cls: "ofs-cp-crew ofs-cp-freehead", text: "Not on a crew", title: "Drop a chip here to take the person off their crew that day" });
    this.dropTarget(free, null, null);
    grid.append(free);
    for (const d of days) {
      const busy = new Set(this.memberships.filter((m) => covers(m, d)).map((m) => m.memberId));
      const cell = h("div", { cls: "ofs-cp-cell ofs-cp-free" }, h("div", { cls: "ofs-cp-chips" },
        ...this.people.filter((p) => !busy.has(p.id)).map((p) => this.chip(p.id, null, d, false, false))));
      this.dropTarget(cell, null, d);
      grid.append(cell);
    }
    return grid;
  }

  /** A person as a chip: ★ for the leader, hatched for time off or a closure, outlined red when on two crews. */
  private chip(personId: string, crewId: string | null, day: DateKey, leader: boolean, double: boolean): HTMLElement {
    const note = this.note(personId, day);
    const name = this.name(personId);
    const others = double ? this.memberships.filter((m) => covers(m, day) && m.memberId === personId && m.crewId !== crewId).map((m) => this.crews.find((c) => c.id === m.crewId)?.name ?? "another crew") : [];
    const tip = [name, crewId ? (leader ? "Leader" : "Member") : null, note.away, !note.works && !note.away ? "Not working this day" : null, others.length ? `Also on ${others.join(", ")}` : null,
      crewId ? "Drag to another crew or day, or right-click to make the leader." : "Drag onto a crew."].filter(Boolean).join("\n");
    const chip = h("div", {
      cls: `ofs-cp-chip${leader ? " ofs-cp-leader" : ""}${note.away ? " ofs-cp-away" : ""}${!note.works ? " ofs-cp-off" : ""}${double ? " ofs-cp-double" : ""}`,
      title: tip, attrs: { role: "button", tabindex: "0", "aria-label": tip.replace(/\n/g, ", ") },
    }, leader ? h("span", { cls: "ofs-sb-leader", text: "★" }) : null, h("span", { cls: "ofs-cp-chipname", text: name }));
    if (crewId) {
      chip.append(button("×", () => void this.change(() => removeOps(this.memberships, crewId, personId, day)), { cls: "ofs-sb-chipx", title: `Take ${name} off this crew on this day` }));
      chip.addEventListener("contextmenu", (ev) => { ev.preventDefault(); void this.toggleLeader(personId, crewId, day); });
    }
    // Pointer events, as on the board's timeline, so dragging works with a mouse, a pen or a finger.
    chip.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || this.saving || (ev.target as HTMLElement).closest("button")) return;
      this.drag = { memberId: personId, fromCrew: crewId, day, x0: ev.clientX, y0: ev.clientY, started: false, ghost: null, over: null };
      document.addEventListener("pointermove", this.onMove);
      document.addEventListener("pointerup", this.onUp, { once: true });
    });
    return chip;
  }

  /** Marks an element as a place to drop a chip: a crew's day, a crew's name (the whole week), or "Not on a crew". */
  private dropTarget(el: HTMLElement, crewId: string | null, day: DateKey | null): void {
    el.dataset.cpTarget = "1";
    el.dataset.cpCrew = crewId ?? "";
    el.dataset.cpDay = day ?? "";
  }

  private targetAt(x: number, y: number): HTMLElement | null {
    const hit = document.elementFromPoint(x, y) as HTMLElement | null;
    const target = hit?.closest<HTMLElement>("[data-cp-target]") ?? null;
    return target && this.el.contains(target) ? target : null;
  }

  private onMove = (ev: PointerEvent): void => {
    const d = this.drag;
    if (!d) return;
    if (!d.started) {
      if (Math.abs(ev.clientX - d.x0) + Math.abs(ev.clientY - d.y0) < 5) return;
      d.started = true;
      this.board.busy++;
      d.ghost = h("div", { cls: "ofs-cp-chip ofs-cp-ghost", text: this.name(d.memberId) });
      document.body.append(d.ghost);
      document.body.classList.add("ofs-sb-dragging");
    }
    ev.preventDefault();
    Object.assign(d.ghost!.style, { left: `${ev.clientX + 10}px`, top: `${ev.clientY + 10}px` });
    const over = this.targetAt(ev.clientX, ev.clientY);
    if (over !== d.over) { d.over?.classList.remove("ofs-cp-over"); over?.classList.add("ofs-cp-over"); d.over = over; }
  };

  private onUp = (ev: PointerEvent): void => {
    document.removeEventListener("pointermove", this.onMove);
    const d = this.drag;
    this.drag = null;
    if (!d?.started) return;
    d.ghost?.remove();
    d.over?.classList.remove("ofs-cp-over");
    document.body.classList.remove("ofs-sb-dragging");
    this.board.busy--;
    const target = this.targetAt(ev.clientX, ev.clientY);
    if (target) void this.dropOn(d, target.dataset.cpCrew || null, target.dataset.cpDay || null);
  };

  /**
   * A chip dropped: on a crew's day it puts the person on that crew that day, taking them off the crew
   * the chip came from; on a crew's name, every shown day of the week; on "Not on a crew", off the crew
   * it came from.
   */
  private async dropOn(drag: Pick<Drag, "memberId" | "fromCrew" | "day">, crewId: string | null, day: DateKey | null): Promise<void> {
    const { memberId, fromCrew, day: fromDay } = drag;
    if (crewId === null) {
      if (fromCrew && fromDay) await this.change(() => removeOps(this.memberships, fromCrew, memberId, fromDay));
      return;
    }
    const steps: (() => MembershipOp[])[] = [];
    const targets = day ? [day] : this.shownDays();
    for (const d of targets) {
      const from = day ? fromDay : d;
      if (fromCrew && from && fromCrew !== crewId) steps.push(() => removeOps(this.memberships, fromCrew, memberId, from));
      if (fromCrew && from && fromCrew === crewId && day && from !== day) steps.push(() => removeOps(this.memberships, fromCrew, memberId, from));
      steps.push(() => assignOps(this.memberships, crewId, memberId, d));
    }
    await this.change(...steps);
  }

  /** Right-click: the person leads the crew, or no longer does, for their membership row that covers the day. */
  private async toggleLeader(personId: string, crewId: string, day: DateKey): Promise<void> {
    const row = this.memberships.find((m) => m.crewId === crewId && m.memberId === personId && covers(m, day));
    if (!row) return;
    this.saving = true;
    try {
      await this.board.data.updateMembership(row.id, { leader: !row.leader });
      row.leader = !row.leader;
      const span = row.from || row.to ? ` (${row.from ? dayFormat.format(asDate(row.from)) : "from the start"} – ${row.to ? dayFormat.format(asDate(row.to)) : "until further notice"})` : "";
      this.board.say(`${this.name(personId)} ${row.leader ? "now leads" : "no longer leads"} ${this.crews.find((c) => c.id === crewId)?.name ?? "the crew"}${span}.`, false);
    } catch (e) { this.board.say(`Couldn't change the leader: ${(e as Error).message}`, true); }
    finally { this.saving = false; }
    this.render();
  }

  /**
   * Runs steps one after another. Each step works out its operations from the rows as they are after the
   * steps before it, so a new row's real id is known before a later step changes it.
   */
  private async change(...steps: (() => MembershipOp[])[]): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    this.render();
    let changed = 0;
    try {
      for (const step of steps) {
        for (const op of step()) {
          const d = this.board.data;
          if (op.kind === "create") {
            const id = await d.createMembership(op.crewId, op.memberId, op.from, op.to, op.leader);
            this.memberships = applyOps(this.memberships, [op], () => id, (m) => this.name(m));
          } else {
            if (op.kind === "update") await d.updateMembership(op.id, { from: op.from, to: op.to });
            else await d.deleteMembership(op.id);
            this.memberships = applyOps(this.memberships, [op], () => "");
          }
          changed++;
        }
      }
      if (changed) this.board.say("Saved.", false);
    } catch (e) {
      this.board.say(`Couldn't save the change: ${(e as Error).message}`, true);
      this.loadedWeek = "";
      void this.load();
    } finally { this.saving = false; }
    this.render();
  }
}
