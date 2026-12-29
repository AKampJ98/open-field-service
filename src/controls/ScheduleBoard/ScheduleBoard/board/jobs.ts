// The side pane with one technician's assigned jobs (D52, BL21.7), most urgent first: overdue, then the
// earliest To Date, priority and age. Those at risk are red (BL21.9). Each has Assign to, Unassign, Open for
// pickup and Change dates. It opens from the jobs chip under the name. Nothing in it is booked: the
// technician picks the time. Pointing at a job shows its window on their row; a job dragged onto a time is
// booked, onto another name reassigned (BL21.7). The top says whether the work fits before it is due.

import type { Board } from "./board";
import type { PlanningDialogs } from "./assign";
import type { Timeline } from "./timeline";
import { dayText, fitText } from "./assign";
import { button, h } from "./dom";
import type { BoardRequirement } from "../../../shared/board";
import { dayNumber } from "../../../shared/availability";
import { atRisk, hoursText, urgency, type PlanJob } from "../../../shared/planning";

const asPlanJob = (r: BoardRequirement): PlanJob => ({ id: r.id, minutes: 0, fromDate: r.fromDate, toDate: r.toDate, priority: r.priorityValue ?? null, createdOn: r.createdOn, location: null });

export class JobsPane {
  readonly el = h("aside", { cls: "ofs-sb-jobspane", attrs: { "aria-label": "Assigned jobs" } });

  constructor(private board: Board, private dialogs: PlanningDialogs, private timeline: Timeline) {
    this.el.addEventListener("pointerleave", () => this.timeline.showWindow(null));
  }

  render(): void {
    const b = this.board;
    const id = b.jobsOf;
    const row = id ? b.rows.get(id) : undefined;
    // BL21.7: from the jobs chip under a name, in every scale, while assigned jobs are on.
    this.el.hidden = !id || !b.assignedJobs() || !!b.find?.assign;
    if (this.el.hidden || !id) { this.el.replaceChildren(); this.timeline.showWindow(null); return; }
    const flex = row?.flex;
    const head = h("div", { cls: "ofs-sb-jobshead" },
      h("span", { cls: "ofs-sb-strong", text: b.resourceName(id) }),
      h("span", { cls: "ofs-sb-spacer" }),
      button("×", () => b.openJobs(null), { cls: "ofs-sb-chipx", title: "Close the jobs" }));
    if (!row?.loaded || !flex) { this.el.replaceChildren(head, h("div", { cls: "ofs-sb-muted", text: "Loading…" })); return; }
    const today = b.today();
    const total = [...flex.minutes.values()].reduce((a, m) => a + m, 0);
    const summary = h("div", { cls: "ofs-sb-muted", text: `${flex.jobs.length} job${flex.jobs.length === 1 ? "" : "s"} · ${hoursText(total)} of work, not booked yet` });
    const fit = flex.fit ? h("div", { cls: flex.fit.fits ? "ofs-sb-muted" : "ofs-sb-tight", text: fitText(flex.fit),
      title: "The work of the jobs due by that day against their free time from now to its end, after their bookings. Travel to the jobs isn't counted." }) : null;
    const items = [...flex.jobs].sort((x, y) => urgency(asPlanJob(x), asPlanJob(y), today)).map((r) => {
      const risk = atRisk(r.toDate, today);
      const due = !r.toDate ? "No due date" : dayNumber(r.toDate) < dayNumber(today) ? `Overdue since ${dayText(r.toDate)}` : `Due ${dayText(r.toDate)}`;
      const item = h("div", { cls: `ofs-sb-jobitem${risk ? " ofs-sb-jobrisk" : ""}`, attrs: { "data-requirement": r.id },
        title: `Drag onto a time to book ${hoursText(flex.minutes.get(r.id) ?? 0)}, or onto another name to reassign it.` },
        h("div", { cls: "ofs-sb-jobline" },
          h("button", { cls: "ofs-sb-resname", text: r.workOrderName || r.name, title: "Open the requirement", attrs: { type: "button" }, on: { click: () => b.host.openRecord("ofs_resourcerequirement", r.id) } }),
          h("span", { cls: "ofs-sb-muted", text: hoursText(flex.minutes.get(r.id) ?? 0) })),
        h("div", { cls: "ofs-sb-muted", text: [r.account, r.city].filter(Boolean).join(" · ") || r.name }),
        h("div", { cls: risk ? "ofs-sb-overdue" : "ofs-sb-muted", text: `${due}${r.priorityName ? ` · ${r.priorityName}` : ""}` }),
        h("div", { cls: "ofs-sb-jobactions" },
          button("Assign to…", () => void b.startAssign(r.id)),
          button("Unassign", () => void b.assignTo(r.id, null)),
          button("Open for pickup", () => void b.setPickup(r.id, true)),
          button("Change dates…", () => void this.dialogs.changeDates(r.id))));
      // BL21.7: its window on the row while pointed at; a drag books or reassigns it like a requirement.
      item.addEventListener("pointerenter", () => this.timeline.showWindow({ resourceId: id, from: r.fromDate, to: r.toDate }));
      item.addEventListener("pointerleave", () => this.timeline.showWindow(null));
      item.addEventListener("pointerdown", (ev) => { if (!(ev.target as HTMLElement).closest(".ofs-sb-jobactions")) this.timeline.beginCreate(ev, r.id); });
      return item;
    });
    this.el.replaceChildren(head, ...(items.length ? [summary] : []), ...(fit ? [fit] : []),
      h("div", { cls: "ofs-sb-muted ofs-sb-jobsnote", text: "Most urgent first. Point at a job to see its window on the row. The technician picks the time, or drag a job onto a time to book it, or onto another name to reassign it." }),
      ...(items.length ? items : [h("div", { cls: "ofs-sb-empty", text: "No assigned jobs with work left." })]));
  }
}
