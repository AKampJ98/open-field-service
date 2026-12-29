// The right-click menu on a booking (BL15.8): open booking, open work order, Move to, Book another
// resource, change status, cancel by picking a canceled status, and delete after a confirmation.
// And on a requirement (D52, BL21.2, BL21.4): Assign to, Unassign, Open for pickup, Book at a time, Change dates.

import type { Board } from "./board";
import type { Toolbar } from "./toolbar";
import { h, select } from "./dom";
import { clock, isCanceled, MINUTE, type BoardBooking, type BoardRequirement } from "../../../shared/board";
import type { PlanningDialogs } from "./assign";
import type { CrewBar } from "../../../shared/crews";
import { localDate } from "../../../shared/availability";

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayOf = (d: string) => dayFormat.format(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))));

interface Item { label: string; action?: () => void; header?: boolean; current?: boolean; danger?: boolean }

export class BookingMenu {
  private el: HTMLElement | null = null;

  constructor(private board: Board, private toolbar: Toolbar, private root: HTMLElement, private dialogs: PlanningDialogs) {}

  /** D52: a requirement's menu in the requirement pane. */
  openRequirement(ev: MouseEvent, r: BoardRequirement): void {
    const b = this.board;
    const items: Item[] = [
      { label: "Open requirement", action: () => b.host.openRecord("ofs_resourcerequirement", r.id) },
      ...(r.workOrderId ? [{ label: "Open work order", action: () => b.host.openRecord("ofs_workorder", r.workOrderId!) }] : []),
      { label: "Plan", header: true },
      // BL21.14: assigning and pickup only while Assigned Jobs and Pickup is on.
      ...(b.assignedJobs() ? [
        { label: r.assignedToId ? "Assign to someone else…" : "Assign to…", action: () => void b.startAssign(r.id) },
        ...(r.assignedToId ? [{ label: `Unassign ${r.assignedToName || "the technician"}`, action: () => void b.assignTo(r.id, null) }] : []),
        r.openForPickup ? { label: "Close for pickup", action: () => void b.setPickup(r.id, false) } : { label: "Open for pickup", action: () => void b.setPickup(r.id, true) },
      ] : []),
      { label: "Book at a time…", action: () => { b.selectRequirement(r.id); void b.findAvailability(); } },
      { label: "Change dates…", action: () => void this.dialogs.changeDates(r.id) },
    ];
    this.show(ev, `Requirement ${r.workOrderName || r.name}`, items);
  }

  /** BL20.5: a crew bar's menu: its work order, Update members, and a status or cancel for every booking in it. */
  openCrew(ev: MouseEvent, bar: CrewBar<BoardBooking>): void {
    const statuses = [...this.board.statuses.values()];
    const first = bar.bookings[0];
    const same = bar.bookings.every((b) => b.statusId === first.statusId) ? first.statusId : null;
    this.show(ev, `Crew job ${first.workOrderName || first.name}`, [
      ...(first.workOrderId ? [{ label: "Open work order", action: () => this.board.host.openRecord("ofs_workorder", first.workOrderId!) }] : []),
      { label: "Update members", action: () => void this.board.updateCrewMembers(bar.id) },
      { label: "Change status for everyone", header: true },
      ...statuses.filter((s) => !isCanceled(s)).map((s) => ({ label: s.name, current: s.id === same, action: () => void this.board.setCrewBarStatus(bar.id, s.id) })),
      { label: "Cancel for everyone", header: true },
      ...statuses.filter((s) => isCanceled(s)).map((s) => ({ label: s.name, current: s.id === same, action: () => void this.board.setCrewBarStatus(bar.id, s.id) })),
      { label: "Delete", header: true },
      { label: "Delete crew job…", danger: true, action: () => void this.confirmDeleteCrew(bar) },
    ]);
  }

  /** BL20.5: delete every booking of a crew's job, once the dispatcher has confirmed. */
  private async confirmDeleteCrew(bar: CrewBar<BoardBooking>): Promise<void> {
    const board = this.board;
    const first = bar.bookings[0];
    const when = `${dayOf(localDate(bar.start, board.zone))}, ${clock(bar.start, board.zone)}–${clock(bar.end, board.zone)}`;
    const people = bar.bookings.map((b) => board.resourceName(b.resourceId)).join(", ");
    const body = h("div", { cls: "ofs-sb-confirm" },
      h("p", {}, h("span", { cls: "ofs-sb-strong", text: first.workOrderName || first.name || "Crew job" }), ` for ${board.resourceName(bar.crewId)}, ${when}.`),
      h("p", { text: `Deleting removes all ${bar.bookings.length} bookings (${people}) for good, and it can't be undone. To keep the history, cancel it for everyone instead.` }));
    const ok = await this.toolbar.modal("Delete crew job", body, () => true, "Delete", true);
    if (ok) await board.deleteCrewBar(bar.id);
  }

  open(ev: MouseEvent, b: BoardBooking): void {
    const statuses = [...this.board.statuses.values()];
    const items: Item[] = [
      { label: "Open booking", action: () => this.board.host.openRecord("ofs_bookableresourcebooking", b.id) },
      ...(b.workOrderId ? [{ label: "Open work order", action: () => this.board.host.openRecord("ofs_workorder", b.workOrderId!) }] : []),
      { label: "Move to…", action: () => void this.moveTo(b) },
      ...(b.requirementId ? [{ label: "Book another resource", action: () => void this.board.bookAnotherResource(b.id) }] : []),
      { label: "Change status", header: true },
      ...statuses.filter((s) => !isCanceled(s)).map((s) => ({ label: s.name, current: s.id === b.statusId, action: () => void this.board.setStatus(b.id, s.id) })),
      { label: "Cancel", header: true },
      ...statuses.filter((s) => isCanceled(s)).map((s) => ({ label: s.name, current: s.id === b.statusId, action: () => void this.board.setStatus(b.id, s.id) })),
      { label: "Delete", header: true },
      { label: "Delete booking…", danger: true, action: () => void this.confirmDelete(b) },
    ];
    this.show(ev, `Booking ${b.workOrderName || b.name}`, items);
  }

  private show(ev: MouseEvent, label: string, items: Item[]): void {
    this.close();
    const menu = h("div", { cls: "ofs-sb-menu", attrs: { role: "menu", "aria-label": label } });
    for (const it of items) {
      if (it.header) { menu.append(h("div", { cls: "ofs-sb-menuhead", text: it.label })); continue; }
      const btn = h("button", { cls: `ofs-sb-menuitem${it.current ? " ofs-sb-current" : ""}${it.danger ? " ofs-sb-danger" : ""}`, text: it.current ? `${it.label} ✓` : it.label, attrs: { type: "button", role: "menuitem" } });
      btn.disabled = !!it.current;
      btn.addEventListener("click", () => { this.close(); it.action?.(); });
      menu.append(btn);
    }
    menu.addEventListener("keydown", (e) => {
      const buttons = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") this.close();
      if (e.key === "ArrowDown") { e.preventDefault(); buttons[(i + 1) % buttons.length]?.focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length]?.focus(); }
    });
    this.root.append(menu);
    const r = this.root.getBoundingClientRect();
    const x = Math.min(ev.clientX - r.left, r.width - menu.offsetWidth - 8);
    const y = Math.min(ev.clientY - r.top, r.height - menu.offsetHeight - 8);
    Object.assign(menu.style, { left: `${Math.max(4, x)}px`, top: `${Math.max(4, y)}px` });
    this.el = menu;
    this.board.busy++;
    (menu.querySelector("button:not(:disabled)") as HTMLButtonElement | null)?.focus();
    window.setTimeout(() => document.addEventListener("pointerdown", this.outside, true), 0);
  }

  close(): void {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    this.board.busy--;
    document.removeEventListener("pointerdown", this.outside, true);
  }

  private outside = (ev: Event): void => { if (this.el && !this.el.contains(ev.target as Node)) this.close(); };

  /** Delete, once the dispatcher has confirmed: it can't be undone, and canceling keeps the history (BL15.8). */
  private async confirmDelete(b: BoardBooking): Promise<void> {
    const board = this.board;
    const when = `${dayOf(localDate(b.start, board.zone))}, ${clock(b.start, board.zone)}–${clock(b.end, board.zone)}`;
    const body = h("div", { cls: "ofs-sb-confirm" },
      h("p", {}, h("span", { cls: "ofs-sb-strong", text: b.workOrderName || b.name || "Booking" }), ` for ${board.resourceName(b.resourceId)}, ${when}.`),
      h("p", { text: "Deleting removes the booking for good, and it can't be undone. To keep the history, cancel it instead by picking a canceled status." }));
    const ok = await this.toolbar.modal("Delete booking", body, () => true, "Delete", true);
    if (ok) await board.deleteBooking(b.id);
  }

  /** Move to a date, time and resource, keeping the length (BL15.8). Times are on the board's clock. */
  private async moveTo(b: BoardBooking): Promise<void> {
    const board = this.board;
    const date = h("input", { cls: "ofs-sb-input", attrs: { type: "date", "aria-label": "Date" } });
    date.value = localDate(b.start, board.zone);
    const time = h("input", { cls: "ofs-sb-input", attrs: { type: "time", step: "900", "aria-label": "Start time" } });
    const m = board.minutesOfDay(b.start);
    time.value = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const res = select("Resource", board.resources.filter((r) => !board.isCrew(r)).map((r) => ({ value: r.id, label: r.name })), b.resourceId, () => undefined);
    const body = h("div", { cls: "ofs-sb-fields" }, h("label", { cls: "ofs-sb-field" }, "Date", date), h("label", { cls: "ofs-sb-field" }, "Start", time), h("label", { cls: "ofs-sb-field" }, "Resource", res),
      h("div", { cls: "ofs-sb-muted", text: `Times are in the board's time zone. The booking keeps its length of ${Math.round((b.end - b.start) / MINUTE)} minutes.` }));
    const target = await this.toolbar.modal("Move to", body, () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || !/^\d{2}:\d{2}$/.test(time.value)) return null;
      const start = board.at(date.value, Number(time.value.slice(0, 2)) * 60 + Number(time.value.slice(3, 5)));
      return { start, resourceId: res.value };
    }, "Move");
    if (target) await board.moveBooking(b.id, target.start, target.start + (b.end - b.start), target.resourceId);
  }
}
