// The Book dialog (BL15.16): marking empty time on a resource, or double-clicking it, opens this
// dialog with the resource, date and times filled in. When the requirement is already known (Book
// another resource, Find availability, or a requirement selected in the list), it is shown as chosen,
// with Change to pick another. Otherwise the dispatcher picks one from a searchable list. Booking a
// requirement that is already booked adds another booking to it (a second technician). The list is
// sorted by Created On (newest or oldest first) or in the requirement view's order, and can show only
// open requirements, those with time left to book, as the To schedule list does.

import type { Board } from "./board";
import type { Toolbar } from "./toolbar";
import { button, h, select } from "./dom";
import { formatDuration, isFullyBooked, MINUTE, remainingMinutes, sortRequirements, type BoardRequirement, type BookSort } from "../../../shared/board";
import { localDate } from "../../../shared/availability";

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const readTime = (v: string) => (/^\d{2}:\d{2}$/.test(v) ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : null);

export class BookDialog {
  constructor(private board: Board, private toolbar: Toolbar) {}

  /** `end` is null after a double-click: the end then follows the chosen requirement's duration until it is changed. */
  async open(resourceId: string, start: number, end: number | null): Promise<void> {
    const b = this.board;
    let chosen: BoardRequirement | undefined = b.requirementById(b.find?.requirement.id ?? b.selectedRequirementId);
    const all = b.bookableRequirements();
    // Open: in the requirement view with time left to book, as the To schedule list shows it.
    const isOpen = (r: BoardRequirement) => b.booked.has(r.id) && !isFullyBooked(r.duration, b.booked.get(r.id) ?? 0);
    let picking = !chosen;
    let endTouched = end !== null;

    const resource = select("Resource", b.resources.map((r) => ({ value: r.id, label: r.name })), resourceId, () => undefined);
    const date = h("input", { cls: "ofs-sb-input", attrs: { type: "date", "aria-label": "Date" } });
    date.value = localDate(start, b.zone);
    const from = h("input", { cls: "ofs-sb-input", attrs: { type: "time", step: "900", "aria-label": "Start" } });
    const to = h("input", { cls: "ofs-sb-input", attrs: { type: "time", step: "900", "aria-label": "End" } });
    const startMinutes = b.minutesOfDay(start);
    from.value = hhmm(startMinutes);
    const setEndFrom = (minutes: number) => { to.value = hhmm(Math.min(24 * 60 - 15, (readTime(from.value) ?? startMinutes) + minutes)); };
    if (end !== null) to.value = hhmm(Math.min(24 * 60 - 15, startMinutes + Math.round((end - start) / MINUTE)));
    else setEndFrom(chosen ? b.bookingMinutes(chosen) : 60);
    to.addEventListener("input", () => { endTouched = true; });
    from.addEventListener("change", () => { if (!endTouched) setEndFrom(chosen ? b.bookingMinutes(chosen) : 60); });

    const facts = (r: BoardRequirement) => {
      const booked = b.booked.get(r.id);
      const state = booked === undefined ? "" : r.duration && remainingMinutes(r.duration, booked) === 0 ? "fully booked" : `${formatDuration(Math.max(0, booked))} booked`;
      return [r.duration ? formatDuration(r.duration) : "No duration", state].filter(Boolean).join(" · ");
    };
    const meta = (r: BoardRequirement) => [r.account, r.city, r.incidentType].filter(Boolean).join(" · ");
    // The priority is a stripe on the left, as on booking cards, so it can't be taken for a selection mark.
    const stripe = (r: BoardRequirement) => ({ borderLeftColor: r.priorityColor ?? "transparent" });

    const section = h("div", { cls: "ofs-sb-field ofs-sb-bookreq" });
    const search = h("input", { cls: "ofs-sb-input ofs-sb-booksearch", attrs: { type: "search", placeholder: "Search work order, account or city", "aria-label": "Search requirements" } });
    const sort = select("Sort requirements", [
      { value: "newest" as BookSort, label: "Newest first" }, { value: "oldest" as BookSort, label: "Oldest first" }, { value: "view" as BookSort, label: "As in the requirement view" },
    ], b.settings.bookSort, (v) => { b.setLayout({ bookSort: v }); drawList(); });
    sort.title = "Newest or oldest Created On first, or the requirement view's order (Active requirements: priority, then From date)";
    const onlyOpen = h("input", { attrs: { type: "checkbox", "aria-label": "Only open requirements" } });
    onlyOpen.checked = b.settings.bookOnlyOpen;
    onlyOpen.addEventListener("change", () => { b.setLayout({ bookOnlyOpen: onlyOpen.checked }); drawList(); });
    const tools = h("div", { cls: "ofs-sb-booktools" }, search, sort,
      h("label", { cls: "ofs-sb-toggle", title: "Only requirements with time left to book, as in the To schedule list" }, onlyOpen, "Only open"));
    const list = h("div", { cls: "ofs-sb-booklist", attrs: { role: "listbox", "aria-label": "Requirements" } });
    const pick = (r: BoardRequirement) => {
      chosen = r;
      picking = false;
      if (!endTouched) setEndFrom(b.bookingMinutes(r));
      draw();
    };
    const drawList = () => {
      const q = search.value.trim().toLowerCase();
      const shown = sortRequirements(all, b.settings.bookSort).filter((r) => (!onlyOpen.checked || isOpen(r))
        && (!q || [r.workOrderName, r.name, r.account, r.city, r.incidentType].some((v) => v.toLowerCase().includes(q))));
      list.replaceChildren(...shown.map((r) => {
        const on = chosen?.id === r.id;
        const item = h("div", { cls: `ofs-sb-bookitem${on ? " ofs-sb-selected" : ""}`, style: stripe(r), title: r.priorityName ? `Priority: ${r.priorityName}` : undefined, attrs: { role: "option", tabindex: "0", "aria-selected": String(on) } },
          h("span", { cls: `ofs-sb-radio${on ? " ofs-sb-radio-on" : ""}`, attrs: { "aria-hidden": "true" } }),
          h("span", { cls: "ofs-sb-strong", text: r.workOrderName || r.name }),
          h("span", { cls: "ofs-sb-bookmeta", text: meta(r) }),
          h("span", { cls: "ofs-sb-bookdur", text: facts(r) }));
        item.addEventListener("click", () => pick(r));
        item.addEventListener("keydown", (ev) => { if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pick(r); } });
        return item;
      }));
      if (!shown.length) list.append(h("div", { cls: "ofs-sb-empty", text: !all.length ? "The requirement view is empty." : onlyOpen.checked ? "No open requirement matches. Untick Only open to see fully booked ones too." : "No requirement matches the search." }));
      list.querySelector<HTMLElement>(".ofs-sb-selected")?.scrollIntoView({ block: "nearest" });
    };
    const draw = () => {
      if (picking || !chosen) {
        section.replaceChildren("Requirement", tools, list);
        drawList();
        search.focus();
        return;
      }
      const r = chosen;
      const change = button("Change", () => { picking = true; draw(); }, { cls: "ofs-sb-linkbtn", title: "Pick another requirement" });
      section.replaceChildren("Requirement",
        h("div", { cls: "ofs-sb-bookchosen", style: stripe(r), title: r.priorityName ? `Priority: ${r.priorityName}` : undefined },
          h("span", { cls: "ofs-sb-strong", text: r.workOrderName || r.name }),
          h("span", { cls: "ofs-sb-bookmeta", text: meta(r) }),
          h("span", { cls: "ofs-sb-bookdur", text: facts(r) }),
          change));
    };
    search.addEventListener("input", drawList);
    // Enter in the search box doesn't book.
    search.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); } });
    draw();

    const body = h("div", { cls: "ofs-sb-bookdlg" },
      section,
      h("div", { cls: "ofs-sb-fields" },
        h("label", { cls: "ofs-sb-field" }, "Resource", resource),
        h("label", { cls: "ofs-sb-field" }, "Date", date),
        h("label", { cls: "ofs-sb-field" }, "Start", from),
        h("label", { cls: "ofs-sb-field" }, "End", to)),
      h("div", { cls: "ofs-sb-muted", text: "Times are in the board's time zone. A requirement that is already booked gets another booking, for example for a second technician." }));
    if (picking) search.setAttribute("data-autofocus", "");

    const result = await this.toolbar.modal("Book", body, () => {
      if (!chosen) throw new Error("Pick a requirement.");
      const s = readTime(from.value), e = readTime(to.value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || s === null || e === null) throw new Error("Enter a date, a start and an end.");
      if (e <= s) throw new Error("The end must be after the start.");
      return { requirementId: chosen.id, resourceId: resource.value, start: b.at(date.value, s), end: b.at(date.value, e) };
    }, "Book");
    if (result) await b.bookRange(result.requirementId, result.resourceId, result.start, result.end);
  }
}
