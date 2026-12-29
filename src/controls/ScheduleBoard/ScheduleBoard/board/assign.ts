// Flexible planning's dialog (D52, BL21): Change dates. Assign works like Find availability, on the board
// itself (Board.startAssign, BL21.2).

import type { Board } from "./board";
import type { Toolbar } from "./toolbar";
import { h } from "./dom";
import { MINUTE } from "../../../shared/board";
import { dayNumber, type DateKey } from "../../../shared/availability";
import { hoursText, type JobsFit } from "../../../shared/planning";

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const dayText = (d: DateKey) => dayFormat.format(new Date(dayNumber(d) * 86400000));
/** BL21.18: "7 h of work due by Thu 24 Dec · 4 h free until then". */
export const fitText = (f: JobsFit) => `${hoursText(f.work)} of work due by ${dayText(f.by)} · ${hoursText(f.free)} free until then${f.fits ? "" : ": it doesn't fit"}`;

export class PlanningDialogs {
  constructor(private board: Board, private toolbar: Toolbar) {}

  /** The job's window, From Date to To Date. */
  async changeDates(requirementId: string): Promise<void> {
    const b = this.board;
    const req = b.requirementById(requirementId);
    if (!req) return;
    const from = h("input", { cls: "ofs-sb-input", attrs: { type: "date", "aria-label": "From Date" } });
    const to = h("input", { cls: "ofs-sb-input", attrs: { type: "date", "aria-label": "To Date", "data-autofocus": "" } });
    from.value = req.fromDate ?? "";
    to.value = req.toDate ?? "";
    const body = h("div", { cls: "ofs-sb-fields" }, h("label", { cls: "ofs-sb-field" }, "From Date", from), h("label", { cls: "ofs-sb-field" }, "To Date", to),
      h("div", { cls: "ofs-sb-muted", text: "The job is done between these dates. The plan puts jobs due soonest first." }));
    const dates = await this.toolbar.modal(`Change dates of ${req.workOrderName || req.name}`, body, () => {
      const f = from.value || null, t = to.value || null;
      const ok = (v: string | null) => v == null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900");
      if (!ok(f) || !ok(t)) return null;
      if (f && t && t < f) throw new Error("To Date can't be before From Date.");
      return { from: f, to: t };
    }, "Save");
    if (dates) await b.changeDates(requirementId, dates.from, dates.to);
  }
}

/** Minutes as "2 h 30 min". */
export const minutesText = (min: number) => (min % 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${min / 60} h`).replace(/^0 h /, "");
export const asMinutes = (ms: number) => Math.round(ms / MINUTE);
