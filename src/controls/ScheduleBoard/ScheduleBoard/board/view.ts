// The board's page: top bar, timeline, a splitter, the requirement pane and messages.

import type { Board, BoardViews, Message } from "./board";
import { Timeline } from "./timeline";
import { Toolbar } from "./toolbar";
import { RequirementPane } from "./requirements";
import { BookingMenu } from "./menu";
import { BookDialog } from "./book";
import { CrewPlanner } from "./planner";
import { PlanningDialogs } from "./assign";
import { JobsPane } from "./jobs";
import { button, h } from "./dom";
import { PANE_SHARE } from "../../../shared/board";

export class BoardView implements BoardViews {
  private timeline: Timeline;
  private toolbar: Toolbar;
  private pane: RequirementPane;
  private menu: BookingMenu;
  private bookDialog: BookDialog;
  private planner: CrewPlanner;
  private dialogs: PlanningDialogs;
  private jobs: JobsPane;
  private main: HTMLElement;
  private toast = h("div", { cls: "ofs-sb-toast", attrs: { role: "status", "aria-live": "polite" } });
  private toastTimer: number | undefined;
  private status = h("div", { cls: "ofs-sb-status" });
  private splitter = h("div", { cls: "ofs-sb-splitter", title: "Drag to resize the requirements", attrs: { role: "separator", tabindex: "0", "aria-orientation": "horizontal", "aria-label": "Resize the requirements", "aria-valuemin": String(PANE_SHARE.min * 100), "aria-valuemax": String(PANE_SHARE.max * 100) } });

  constructor(private root: HTMLElement, private board: Board) {
    root.classList.add("ofs-sb");
    this.timeline = new Timeline(board, {
      openMenu: (ev, b) => this.menu.open(ev, b),
      openCrewMenu: (ev, bar) => this.menu.openCrew(ev, bar),
      openBook: (r, start, end) => void this.bookDialog.open(r, start, end),
      handOver: (barId, toCrewId, start, end) => void this.confirmHandOver(barId, toCrewId, start, end),
    });
    this.toolbar = new Toolbar(board, this.timeline, root);
    this.bookDialog = new BookDialog(board, this.toolbar);
    this.dialogs = new PlanningDialogs(board, this.toolbar);
    this.menu = new BookingMenu(board, this.toolbar, root, this.dialogs);
    this.pane = new RequirementPane(board, this.timeline, () => this.layout(), {
      openMenu: (ev, r) => this.menu.openRequirement(ev, r),
      assign: (id) => void board.startAssign(id),
    });
    this.planner = new CrewPlanner(board);
    this.jobs = new JobsPane(board, this.dialogs, this.timeline);
    const main = h("div", { cls: "ofs-sb-main" }, this.timeline.el, this.jobs.el, this.toolbar.selection);
    this.main = main;
    this.splitter.addEventListener("pointerdown", this.startResize);
    this.splitter.addEventListener("keydown", (ev) => {
      const step = ev.key === "ArrowUp" ? 0.05 : ev.key === "ArrowDown" ? -0.05 : 0;
      if (!step) return;
      ev.preventDefault();
      this.board.setLayout({ paneShare: this.clampShare(this.board.settings.paneShare + step) });
      this.layout();
    });
    root.replaceChildren(this.toolbar.el, this.status, main, this.splitter, this.pane.el, this.planner.el, this.toast);
    this.layout();
  }

  /** BL20.5: a crew's job dropped on another crew's row is handed over once the dispatcher confirms. */
  private async confirmHandOver(barId: string, toCrewId: string, start: number, end: number): Promise<void> {
    const bar = this.board.findBar(barId);
    if (!bar) return;
    const job = bar.bookings[0].workOrderName || bar.bookings[0].name || "the job";
    const body = h("div", { cls: "ofs-sb-confirm" },
      h("p", {}, "Hand ", h("span", { cls: "ofs-sb-strong", text: job }), ` over from ${this.board.resourceName(bar.crewId)} to ${this.board.resourceName(toCrewId)}?`),
      h("p", { text: `${this.board.resourceName(toCrewId)} is booked with the people on it that day, and ${this.board.resourceName(bar.crewId)}'s ${bar.bookings.length} booking${bar.bookings.length === 1 ? " is" : "s are"} canceled.` }));
    const ok = await this.toolbar.modal("Hand over to another crew", body, () => true, "Hand over");
    if (ok) await this.board.handOverCrewBar(barId, toCrewId, start, end);
    else this.timeline.renderRows();
  }

  /** The requirement pane's height, or only its bar when it is hidden (kept per browser). */
  layout(): void {
    const s = this.board.settings;
    // BL20.8: the crew planner's own page shows only the planner.
    const crews = this.board.mode === "crews";
    this.toolbar.el.hidden = crews;
    this.main.hidden = crews;
    this.pane.el.hidden = crews;
    this.planner.el.hidden = !crews;
    this.pane.el.classList.toggle("ofs-sb-collapsed", !s.paneOpen);
    this.pane.el.style.flex = s.paneOpen ? `0 0 ${Math.round(s.paneShare * 1000) / 10}%` : "0 0 auto";
    this.splitter.hidden = crews || !s.paneOpen;
    this.splitter.setAttribute("aria-valuenow", String(Math.round(s.paneShare * 100)));
  }

  private clampShare(v: number): number { return Math.min(PANE_SHARE.max, Math.max(PANE_SHARE.min, v)); }

  /** Dragging the splitter sets the pane's share of the board's height. */
  private startResize = (ev: PointerEvent): void => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const style = getComputedStyle(this.root);
    const rect = this.root.getBoundingClientRect();
    const bottom = rect.bottom - parseFloat(style.paddingBottom);
    const inner = rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const move = (e: PointerEvent) => {
      this.board.settings.paneShare = this.clampShare((bottom - e.clientY) / inner);
      this.layout();
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.body.classList.remove("ofs-sb-resizing");
      this.board.busy--;
      this.board.setLayout({ paneShare: this.board.settings.paneShare });
    };
    this.board.busy++;
    document.body.classList.add("ofs-sb-resizing");
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up, { once: true });
  };

  render(): void {
    // Keep the focus and caret in place when parts are redrawn under the user's hands.
    const active = document.activeElement as HTMLElement | null;
    const key = active && this.root.contains(active) ? active.getAttribute("aria-label") : null;
    const caret = active instanceof HTMLInputElement && active.type === "search" ? active.selectionStart : null;
    this.status.replaceChildren();
    this.layout();
    if (this.board.loadError) this.status.append(h("div", { cls: "ofs-sb-error", text: this.board.loadError }));
    try {
      if (this.board.mode === "crews") this.planner.show();
      else {
        this.toolbar.render();
        this.timeline.render();
        this.pane.render();
        this.jobs.render();
      }
    } catch (e) {
      // Say what went wrong on the board itself rather than leaving a blank control.
      this.status.append(h("div", { cls: "ofs-sb-error", text: `The board couldn't draw: ${(e as Error).message}` }));
      console.error("Schedule board", e);
    }
    if (key) {
      const again = [...this.root.querySelectorAll<HTMLElement>("[aria-label]")].find((e) => e.getAttribute("aria-label") === key);
      if (again && again !== document.activeElement) {
        again.focus();
        if (caret !== null && again instanceof HTMLInputElement) again.setSelectionRange(caret, caret);
      }
    }
  }

  renderRows(): void {
    if (this.board.mode === "crews") return;
    try { this.timeline.renderRows(); this.jobs.render(); this.pane.render(); } catch (e) { console.error("Schedule board", e); this.showMessage({ text: `The board couldn't draw: ${(e as Error).message}`, error: true }); }
  }

  showMessage(m: Message | null): void {
    window.clearTimeout(this.toastTimer);
    this.toast.replaceChildren();
    this.toast.className = "ofs-sb-toast";
    if (!m) return;
    this.toast.classList.add("ofs-sb-show");
    if (m.error) this.toast.classList.add("ofs-sb-toast-error");
    this.toast.append(h("span", { text: m.text }), button("×", () => this.showMessage(null), { cls: "ofs-sb-chipx", title: "Close message" }));
    if (!m.error) this.toastTimer = window.setTimeout(() => this.showMessage(null), 5000);
  }

  destroy(): void { this.timeline.destroy(); this.toolbar.destroy(); this.menu.close(); }
}
