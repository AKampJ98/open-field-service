// The requirement pane (BL15.4): rows from a requirement view, with booked and remaining time
// (BL04.9), a search box, the fully-booked toggle, Find availability and Book. Rows are dragged
// onto the timeline to book them (BL15.5).

import type { Board } from "./board";
import type { Timeline } from "./timeline";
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

  constructor(private board: Board, private timeline: Timeline, private onLayout: () => void) {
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
    this.bar.replaceChildren(
      h("span", { cls: "ofs-sb-paneTitle", text: `To schedule${count}` }),
      select("Requirement view", views, b.settings.requirementViewId ?? "", (id) => void b.setRequirementView(id)),
      this.search, toggle,
      h("span", { cls: "ofs-sb-spacer" }),
      button("Find availability", () => void b.findAvailability(), { disabled: !selected, title: selected ? `Find resources free for ${selected.workOrderName || selected.name}` : "Select a requirement first" }),
      button("Book", () => void b.book(), { cls: "ofs-sb-primary", title: "Book with the booking form, using the selected requirement and slot" }),
      collapse,
    );
    this.renderList();
  }

  private renderList(): void {
    const b = this.board;
    const rows = b.shownRequirements();
    const head = h("div", { cls: "ofs-sb-reqrow ofs-sb-reqhead", attrs: { role: "row" } },
      ...["", "Work order", "Account", "City", "Incident type", "Duration", "Booked / remaining", "From – To"].map((t) => h("div", { text: t, attrs: { role: "columnheader" } })));
    const items = rows.map((r) => {
      const booked = b.booked.get(r.id) ?? 0;
      const remaining = remainingMinutes(r.duration, booked);
      const overdue = r.toDate && dayNumber(r.toDate) < dayNumber(b.today());
      const dates = r.fromDate || r.toDate ? `${r.fromDate ? date(r.fromDate) : "…"} – ${r.toDate ? date(r.toDate) : "…"}` : "";
      const row = h("div", {
        cls: `ofs-sb-reqrow${r.id === b.selectedRequirementId ? " ofs-sb-selected" : ""}`,
        attrs: { role: "row", tabindex: "0", "aria-selected": String(r.id === b.selectedRequirementId), "data-requirement": r.id },
        title: `Drag onto a resource to book ${hm(b.bookingMinutes(r))}. Click to select it for Find availability or Book; double-click to open it.`,
      },
      h("div", { attrs: { role: "gridcell" } }, h("span", { cls: "ofs-sb-prio", style: { background: r.priorityColor ?? "transparent", borderColor: r.priorityColor ?? "#8a8886" }, title: r.priorityName ? `Priority: ${r.priorityName}` : "No priority", attrs: { "aria-label": r.priorityName ? `Priority ${r.priorityName}` : "No priority" } })),
      h("div", { cls: "ofs-sb-strong", text: r.workOrderName || r.name, attrs: { role: "gridcell" } }),
      h("div", { text: r.account, attrs: { role: "gridcell" } }),
      h("div", { text: r.city, attrs: { role: "gridcell" } }),
      h("div", { text: r.incidentType, attrs: { role: "gridcell" } }),
      h("div", { text: r.duration ? hm(r.duration) : "–", title: r.duration ? undefined : "No Duration: a drop books 1 hour", attrs: { role: "gridcell" } }),
      h("div", { text: `${hm(booked)} / ${r.duration ? hm(remaining) : "–"}`, attrs: { role: "gridcell" } }),
      h("div", { cls: overdue ? "ofs-sb-overdue" : "", text: overdue ? `${dates} · overdue` : dates, attrs: { role: "gridcell" } }));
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
      });
      return row;
    });
    const empty = b.loading ? "Loading…" : b.requirements.length && !rows.length ? "Everything in this view is fully booked. Tick Show fully booked to see it." : "Nothing to schedule in this view.";
    // Drawing the list again replaces its rows: keep the keyboard on the row it was on (Space, a refresh).
    const active = this.list.ownerDocument.activeElement;
    const focused = active instanceof HTMLElement && this.list.contains(active) ? active.dataset.requirement : undefined;
    this.list.replaceChildren(head, ...(items.length ? items : [h("div", { cls: "ofs-sb-empty", text: empty })]));
    if (focused) items.find((row) => row.dataset.requirement === focused)?.focus({ preventScroll: true });
  }
}
