// The requirement pane (BL15.4): rows from a requirement view, with booked and remaining time
// (BL04.9), a search box, the fully-booked toggle, Find availability and Book. Rows are dragged
// onto the timeline to book them (BL15.5), or onto a name or a week to assign them (D52, BL21.2).
// Flexible planning adds Assign, the At risk list and who has each job (BL21.9).

import type { Board } from "./board";
import type { Timeline } from "./timeline";
import type { BoardRequirement } from "../../../shared/board";

export interface RequirementHooks {
  openMenu(ev: MouseEvent, r: BoardRequirement): void;
  assign(requirementId: string): void;
}
import { button, h, iconButton, select } from "./dom";
import { remainingMinutes } from "../../../shared/board";
import { dayNumber, type DateKey } from "../../../shared/availability";

const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const date = (d: DateKey) => dateFormat.format(new Date(dayNumber(d) * 86400000));
const hm = (min: number) => (min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`).replace(/^0 h /, "");

export class RequirementPane {
  readonly el = h("section", { cls: "ofs-sb-reqpane", attrs: { "aria-label": "To schedule" } });
  private bar = h("div", { cls: "ofs-sb-reqbar" });
  private list = h("div", { cls: "ofs-sb-reqlist", attrs: { role: "grid", "aria-label": "Requirements to schedule" } });
  private search = h("input", { cls: "ofs-sb-input", attrs: { type: "search", placeholder: "Search work orders", "aria-label": "Search requirements" } });
  private searchTimer: number | undefined;
  /** The last click on a row, to tell a double-click (the list is redrawn between the two clicks). */
  private lastClick: { id: string; at: number } | null = null;

  constructor(private board: Board, private timeline: Timeline, private onLayout: () => void, private hooks: RequirementHooks) {
    this.search.addEventListener("input", () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => void this.board.setRequirementSearch(this.search.value), 350);
    });
    this.el.append(this.bar, this.list);
  }

  render(): void {
    const b = this.board;
    const views = b.requirementViews.map((v) => ({ value: v.id, label: v.personal ? `${v.name} (mine)` : v.name }));
    const selected = b.requirements.find((r) => r.id === b.selectedRequirementId);
    const toggle = h("label", { cls: "ofs-sb-toggle" }, (() => {
      const c = h("input", { attrs: { type: "checkbox" } });
      c.checked = b.settings.showFullyBooked;
      c.addEventListener("change", () => b.setToggle("showFullyBooked", c.checked));
      return c;
    })(), "Show fully booked");
    const open = b.settings.paneOpen;
    const collapse = iconButton(open ? "down" : "up", "Show or hide the requirements", () => {
      b.setLayout({ paneOpen: !b.settings.paneOpen });
      this.onLayout();
      this.render();
    });
    collapse.setAttribute("aria-expanded", String(open));
    const count = b.loading ? "" : ` (${b.shownRequirements().length})`;
    // BL21.9: At risk lists the jobs not fully booked whose To Date has passed or is within two days, whoever has them.
    const on = b.assignedJobs();
    const risk = on ? b.atRisk().length : 0;
    if (b.riskOnly && !on) b.riskOnly = false;
    const riskButton = on ? button(`At risk (${risk})`, () => b.setRiskOnly(!b.riskOnly),
      { pressed: b.riskOnly, cls: `ofs-sb-riskbtn${b.riskOnly ? " ofs-sb-on" : ""}${risk ? " ofs-sb-active" : ""}`,
        title: "Jobs not fully booked whose To Date has passed or is within two days: with the office, assigned or open for pickup" }) : null;
    const assignable = selected ?? (b.selectedRequirementId ? b.requirementById(b.selectedRequirementId) : undefined);
    this.bar.replaceChildren(...[
      h("span", { cls: "ofs-sb-paneTitle", text: b.riskOnly ? `At risk${count}` : `To schedule${count}` }),
      b.riskOnly ? null : select("Requirement view", views, b.settings.requirementViewId ?? "", (id) => void b.setRequirementView(id)),
      b.riskOnly ? null : this.search, b.riskOnly ? null : toggle, riskButton,
      h("span", { cls: "ofs-sb-spacer" }),
      on ? button("Assign", () => assignable && this.hooks.assign(assignable.id), { disabled: !assignable, cls: b.find?.assign ? "ofs-sb-on" : "",
        title: assignable ? `Give ${assignable.workOrderName || assignable.name} to a technician, who picks the time: see who would have it done soonest` : "Select a requirement first" }) : null,
      button("Find availability", () => void b.findAvailability(), { disabled: !assignable, title: assignable ? `Find resources free for ${assignable.workOrderName || assignable.name}` : "Select a requirement first" }),
      button("Book", () => void b.book(), { cls: "ofs-sb-primary", title: "Book with the booking form, using the selected requirement and slot" }),
      collapse,
    ].filter((x): x is HTMLElement => !!x));
    this.renderList();
  }

  private renderList(): void {
    const b = this.board;
    const rows = b.shownRequirements();
    // BL21.14: no Assigned column while assigned jobs are off.
    const on = b.assignedJobs();
    this.list.classList.toggle("ofs-sb-noassign", !on);
    const head = h("div", { cls: "ofs-sb-reqrow ofs-sb-reqhead", attrs: { role: "row" } },
      ...["", "Work order", "Account", "City", "Incident type", "Duration", "Booked / remaining", "From – To", ...(on ? ["Assigned"] : [])].map((t) => h("div", { text: t, attrs: { role: "columnheader" } })));
    const items = rows.map((r) => {
      const booked = b.booked.get(r.id) ?? 0;
      const remaining = remainingMinutes(r.duration, booked);
      const overdue = r.toDate && dayNumber(r.toDate) < dayNumber(b.today());
      const dates = r.fromDate || r.toDate ? `${r.fromDate ? date(r.fromDate) : "…"} – ${r.toDate ? date(r.toDate) : "…"}` : "";
      const row = h("div", {
        cls: `ofs-sb-reqrow${r.id === b.selectedRequirementId ? " ofs-sb-selected" : ""}`,
        attrs: { role: "row", tabindex: "0", "aria-selected": String(r.id === b.selectedRequirementId), "data-requirement": r.id },
        title: on ? `Drag onto a time to book ${hm(b.bookingMinutes(r))}, or onto a name or a week to assign it. Click to select it; double-click to open it; right-click for more.`
          : `Drag onto a time to book ${hm(b.bookingMinutes(r))}. Click to select it; double-click to open it; right-click for more.`,
      },
      h("div", { attrs: { role: "gridcell" } }, h("span", { cls: "ofs-sb-prio", style: { background: r.priorityColor ?? "transparent", borderColor: r.priorityColor ?? "#8a8886" }, title: r.priorityName ? `Priority: ${r.priorityName}` : "No priority", attrs: { "aria-label": r.priorityName ? `Priority ${r.priorityName}` : "No priority" } })),
      h("div", { cls: "ofs-sb-strong", text: r.workOrderName || r.name, attrs: { role: "gridcell" } }),
      h("div", { text: r.account, attrs: { role: "gridcell" } }),
      h("div", { text: r.city, attrs: { role: "gridcell" } }),
      h("div", { text: r.incidentType, attrs: { role: "gridcell" } }),
      h("div", { text: r.duration ? hm(r.duration) : "–", title: r.duration ? undefined : "No Duration: a drop books 1 hour", attrs: { role: "gridcell" } }),
      h("div", { text: `${hm(booked)} / ${r.duration ? hm(remaining) : "–"}`, attrs: { role: "gridcell" } }),
      h("div", { cls: overdue ? "ofs-sb-overdue" : "", text: overdue ? `${dates} · overdue` : dates, attrs: { role: "gridcell" } }),
      on ? h("div", { cls: r.openForPickup ? "ofs-sb-pickup" : "", text: r.assignedToName || (r.openForPickup ? "Open for pickup" : ""), attrs: { role: "gridcell" } }) : null);
      row.addEventListener("pointerdown", (ev) => this.timeline.beginCreate(ev, r.id));
      // BL15.4: a click selects; a double-click opens the requirement in the side pane.
      row.addEventListener("click", () => {
        const now = Date.now();
        if (this.lastClick?.id === r.id && now - this.lastClick.at < 450) { this.lastClick = null; b.host.openRecord("ofs_resourcerequirement", r.id); return; }
        this.lastClick = { id: r.id, at: now };
        if (b.selectedRequirementId !== r.id) b.selectRequirement(r.id);
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === " ") { ev.preventDefault(); b.selectRequirement(r.id); }
        if (ev.key === "Enter") { ev.preventDefault(); b.host.openRecord("ofs_resourcerequirement", r.id); }
        if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) { ev.preventDefault(); const rr = row.getBoundingClientRect(); this.hooks.openMenu(new MouseEvent("contextmenu", { clientX: rr.left + 24, clientY: rr.bottom }), r); }
      });
      row.addEventListener("contextmenu", (ev) => { ev.preventDefault(); this.hooks.openMenu(ev, r); });
      return row;
    });
    const empty = b.loading ? "Loading…" : b.riskOnly ? "No job is at risk." : b.requirements.length && !rows.length ? "Everything in this view is fully booked. Tick Show fully booked to see it." : "Nothing to schedule in this view.";
    // Drawing the list again replaces its rows: keep the keyboard on the row it was on (Space, a refresh).
    const active = this.list.ownerDocument.activeElement;
    const focused = active instanceof HTMLElement && this.list.contains(active) ? active.dataset.requirement : undefined;
    this.list.replaceChildren(head, ...(items.length ? items : [h("div", { cls: "ofs-sb-empty", text: empty })]));
    if (focused) items.find((row) => row.dataset.requirement === focused)?.focus({ preventScroll: true });
  }
}
