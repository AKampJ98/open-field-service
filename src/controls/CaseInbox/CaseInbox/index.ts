// Open Field Service · the Case Inbox (D53, BL22.18): cases as an inbox, one line for each case however many emails it
// has, the case with the newest received email first. On the Case Inbox view only; other views keep the standard grid.
// - The rows are the view's own (its data set), so the view's filter, the search box and the commands above the list work.
// - The filters All, Unread, Mine, Unassigned and queue go to the server with the view.
// - Choosing a case shows its newest received email (shared/emailview.ts) with Reply, and marks the case read for
//   everyone; Mark as Unread undoes that. Opening the case marks it read too (case.js).
// - Every minute it is on screen it asks whether a case or its email changed, and touches only the lines that did: the
//   rest of the page, the scrolling and the email being read stay as they are.
// It reads and writes with the user's own rights.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { button, cleanId, el, icon, listDate, messageOf, text } from "../../shared/dom";
import { newestBy, partyName, senderOf, snippet } from "../../shared/emails";
import { EmailData, type CaseEmail } from "../../shared/emaildata";
import { EmailView, hasFiles, paperclip } from "../../shared/emailview";
import { FilePreview, FileStore } from "../../shared/filepreview";

type DataSet = ComponentFramework.PropertyTypes.DataSet;
type Reference = ComponentFramework.EntityReference;
type Filter = "all" | "unread" | "mine" | "unassigned";

const FILTERS: [Filter, string, string][] = [
  ["all", "All", "Every case with email"], ["unread", "Unread", "Cases with an email nobody has read"],
  ["mine", "Mine", "Cases you own"], ["unassigned", "Unassigned", "Cases a team owns: nobody has taken them yet"],
];
/** Condition operators of the platform: ConditionOperator Equal and EqualUserId. */
const EQUAL = 0, MINE = 41;
/** "owneridtype" of a record a team owns: the team table's type code. */
const TEAM = "9";
/** New email and other changes show by themselves: the inbox asks for them this often while it is on screen. */
const REFRESH_MS = 60000;
/** Narrower than this, the list and the email take turns. */
const NARROW = 760;

/** The filter stays while the app is open, so coming back from a case finds the inbox as it was. */
const kept: { filter: Filter; queue: string } = { filter: "all", queue: "" };

interface CaseRow {
  id: string; title: string; number: string; customer: string; priority: string; status: string; queue: string; owner: string;
  mine: boolean; unassigned: boolean; closed: boolean; unread: boolean; when: string;
}
/** A case in the list; "shows" is everything on it as text, to see whether it changed. */
interface Line { button: HTMLButtonElement; first: HTMLElement; shows: string }

export class CaseInbox implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private list!: HTMLElement;
  private head!: HTMLElement;
  private queues!: HTMLSelectElement;
  private more!: HTMLButtonElement;
  private readonly filters = new Map<Filter, HTMLButtonElement>();
  private readonly store = new FileStore(() => this.context);
  private readonly preview = new FilePreview(this.store, () => this.context);
  private readonly data = new EmailData(() => this.context);
  private readonly view = new EmailView({ host: () => this.context, data: this.data, store: this.store, preview: this.preview, changed: () => this.refresh() });
  private readonly items = new Map<string, Line>();
  private readonly unread = new Map<string, { value: boolean; when: string }>(); // changed here, until the rows are read again
  private rows: CaseRow[] = [];
  private emails = new Map<string, CaseEmail>(); // the newest received email of each case
  private answered = new Set<string>();
  private chosen = "";
  private shownEmail = "";
  private shownFacts = "";
  private changedHere = ""; // the chosen case, once it was read or taken here
  private loads = 0; // a slow answer to an older load is dropped
  private drawn = "";
  private clock = 0;
  private asked = 0; // when the inbox last asked for changes
  private newest = 0; // the newest change of any case with email, as Dataverse numbers changes
  private known = ""; // what the list was drawn from
  private pages = 1; // opened with Show more
  private read = -1; // how many rows there were when the next page was asked for
  private background = false; // asked for by the clock, not by the user
  private destroyed = false;
  private size: ResizeObserver | null = null;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    context.mode.trackContainerResize(true);
    this.root = el("div", "ofs-em ofs-ci");
    container.appendChild(this.root);

    const bar = el("div", "ofs-ci-bar");
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "Filter the inbox");
    for (const [filter, words, tip] of FILTERS) {
      const b = el("button", "ofs-ci-filter", words);
      b.type = "button";
      b.title = tip;
      b.addEventListener("click", () => { kept.filter = filter; this.applyFilter(); });
      this.filters.set(filter, b);
      bar.appendChild(b);
    }
    this.queues = el("select", "ofs-ci-queue");
    this.queues.setAttribute("aria-label", "Queue");
    this.queues.hidden = true;
    this.queues.addEventListener("change", () => { kept.queue = this.queues.value; this.applyFilter(); });
    bar.appendChild(this.queues);
    bar.appendChild(el("span", "ofs-ci-gap"));
    bar.appendChild(button("ofs-em-button ofs-em-quiet", "Refresh", "refresh", () => this.refresh()));
    this.root.appendChild(bar);

    const split = el("div", "ofs-em-split");
    this.list = el("div", "ofs-em-list");
    this.list.addEventListener("keydown", (e) => this.arrows(e));
    this.more = el("button", "ofs-ci-more", "Show more");
    this.more.type = "button";
    this.more.addEventListener("click", () => { this.more.disabled = true; this.pages++; this.cases.paging.loadNextPage(); });
    split.appendChild(this.list);
    const pane = el("div", "ofs-em-pane");
    pane.appendChild(button("ofs-em-button ofs-em-back", "Back to the inbox", "previous", () => this.back(), "Inbox"));
    this.head = el("div", "ofs-ci-head");
    this.head.hidden = true;
    pane.appendChild(this.head);
    pane.appendChild(this.view.root);
    split.appendChild(pane);
    this.root.appendChild(split);
    this.note("Loading…");
    this.view.show(null, "Choose a case to read its newest email.");

    this.size = new ResizeObserver(() => this.root.classList.toggle("ofs-em-narrow", this.root.clientWidth > 0 && this.root.clientWidth < NARROW));
    this.size.observe(this.root);
    this.asked = Date.now();
    this.clock = window.setInterval(() => { if (this.onScreen()) void this.check(); }, REFRESH_MS);
    document.addEventListener("visibilitychange", this.cameBack);
    void this.loadQueues();
    this.showFilter();
    if (kept.filter !== "all" || kept.queue) this.applyFilter();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const height = context.mode.allocatedHeight;
    this.root.style.height = height > 0 ? `${height}px` : "calc(100vh - 190px)";
    const cases = this.cases;
    if (cases.loading) return;
    if (cases.error && this.background && this.items.size) return; // a short break doesn't empty the list: the next minute tries again
    if (cases.error) { this.rows = []; this.drawn = ""; this.note(`The cases could not be read. ${cases.errorMessage ?? ""}`.trim(), true); return; }
    // Reading the view again starts at its first page: the pages opened with Show more come back before the list changes.
    const count = cases.sortedRecordIds.length;
    if (cases.paging.hasNextPage && count < this.pages * cases.paging.pageSize && count !== this.read) {
      this.read = count;
      cases.paging.loadNextPage();
      return;
    }
    this.read = -1;
    const rows = cases.sortedRecordIds.map((id) => this.row(cases.records[id])).sort((a, b) => b.when.localeCompare(a.when));
    // The rows were read again: a change made here counts until they show it, or a newer email came.
    for (const r of rows) {
      const mine = this.unread.get(r.id);
      if (mine && (mine.value === r.unread || mine.when !== r.when)) this.unread.delete(r.id);
      else if (mine) r.unread = mine.value;
    }
    // Reading or taking a case takes it out of Unread or Unassigned: it stays until another case is chosen.
    const open = kept.filter !== "all" && this.changedHere ? this.rows.find((r) => r.id === this.changedHere) : undefined;
    if (open && !rows.some((r) => r.id === open.id)) { rows.push(open); rows.sort((a, b) => b.when.localeCompare(a.when)); }
    const shape = JSON.stringify([rows, cases.paging.hasNextPage]);
    if (shape === this.drawn) return;
    this.drawn = shape;
    this.rows = rows;
    void this.load();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    this.destroyed = true;
    this.loads++;
    window.clearInterval(this.clock);
    document.removeEventListener("visibilitychange", this.cameBack);
    this.preview.close(false);
    this.view.destroy();
    this.store.clear();
    this.size?.disconnect();
  }

  // ---------- Reading ----------

  private get cases(): DataSet { return this.context.parameters.cases; }

  private row(record: ComponentFramework.PropertyHelper.DataSetApi.EntityRecord): CaseRow {
    const words = (column: string) => record.getFormattedValue(column) ?? "";
    const owner = record.getValue("ownerid") as Reference | null;
    const when = record.getValue("ofs_lastemailreceived") as Date | string | null;
    const unread = record.getValue("ofs_unreademail") as boolean | string | number | null;
    const date = when ? new Date(when) : null;
    return {
      id: cleanId(record.getRecordId()), title: words("ofs_title"), number: words("ofs_ticketnumber"), customer: words("ofs_account") || words("ofs_contact"),
      priority: words("ofs_priority"), status: words("statuscode"), queue: words("ofs_queue"), owner: words("ownerid"),
      mine: cleanId(idOf(owner)) === this.me, unassigned: tableOf(owner) === "team", closed: String(record.getValue("statecode") ?? "0") === "1",
      unread: unread === true || unread === "1" || unread === 1 || unread === "true", when: date && !Number.isNaN(date.getTime()) ? date.toISOString() : "",
    };
  }

  /** Reads the emails of the rows and draws the list; "sameRows": the view was not read again before this. */
  private async load(sameRows = false): Promise<void> {
    const load = ++this.loads;
    const current = () => load === this.loads && !this.destroyed;
    // The first time, the list fills up as the emails are read. After that a line changes once, when all of it is known.
    const first = !this.items.size;
    if (first || !this.rows.length) this.draw();
    if (!this.rows.length) return;
    try {
      const all = await this.data.ofCases(this.rows.map((r) => r.id));
      if (!current()) return;
      const known = JSON.stringify([new Date().toDateString(), this.rows, this.cases.paging.hasNextPage, all.map((e) => [e.id, e.caseId, e.status, e.modified])]);
      if (known === this.known && !first) return;
      // A case whose emails are all gone was probably deleted, which no other case shows: the view knows.
      if (sameRows && this.rows.some((r) => this.emails.has(r.id) && !all.some((e) => e.caseId === r.id))) { this.refresh(true); return; }
      const received = newestBy(all.filter((e) => e.incoming), (e) => e.caseId);
      const last = newestBy(all.filter((e) => e.incoming || e.status === 3), (e) => e.caseId);
      const emails = [...received.values()];
      await this.data.complete(emails);
      if (!first) {
        await this.data.readTexts(emails, current);
        await Promise.all(emails.map((e) => this.data.textOf(e)));
      }
      if (!current()) return;
      this.emails = received;
      this.answered = new Set([...last].filter(([, e]) => !e.incoming).map(([id]) => id));
      this.draw();
      this.known = known;
      // The email being read stays, also when a newer one came: the case's line shows that, and choosing it opens the newer one.
      const reading = all.some((e) => e.id === this.shownEmail && e.caseId === this.chosen);
      this.showChosen(!!this.chosen && !reading);
      if (first) await this.data.readTexts(emails, () => { if (current()) this.firstLines(); return current(); });
    } catch (error) {
      if (current() && !(this.background && this.items.size)) this.note(`The emails could not be read. ${messageOf(error)}`.trim(), true);
    }
  }

  /** The queues whose email becomes cases, for the filter; it shows when there is more than one. */
  private async loadQueues(): Promise<void> {
    try {
      const rows = (await this.context.webAPI.retrieveMultipleRecords("queue", "?$select=queueid,name&$filter=ofs_createcases eq true and statecode eq 0&$orderby=name")).entities;
      if (this.destroyed) return;
      const known = rows.some((r) => cleanId(r.queueid) === kept.queue);
      if (rows.length < 2 && !known) return;
      for (const [value, words] of [["", "All queues"], ...rows.map((r) => [cleanId(r.queueid), text(r, "name")])]) {
        const o = el("option", undefined, words);
        o.value = value;
        this.queues.appendChild(o);
      }
      this.queues.value = known ? kept.queue : "";
      this.queues.hidden = false;
    } catch { /* No rights to read queues: no queue filter. */ }
  }

  private onScreen(): boolean { return document.visibilityState === "visible" && !!this.root.offsetParent; }

  /** Back on this page after a while: what came in the meantime shows at once. */
  private readonly cameBack = (): void => { if (this.onScreen() && Date.now() - this.asked >= REFRESH_MS) void this.check(); };

  /**
   * What changed since the last time? The view is read again only when a case did, because that also redraws Dynamics'
   * own commands above the list. An answer sent from elsewhere changes no case, so the emails are looked at as well.
   */
  private async check(): Promise<void> {
    this.asked = Date.now();
    this.background = true;
    try {
      const rows = (await this.context.webAPI.retrieveMultipleRecords("ofs_case", "?$select=versionnumber&$filter=ofs_lastemailreceived ne null&$orderby=versionnumber desc&$top=1")).entities;
      const newest = Number(rows[0]?.versionnumber ?? 0);
      if (this.destroyed || this.cases.loading) return;
      if (newest === this.newest) { if (this.rows.length) await this.load(true); return; }
      this.newest = newest;
      this.refresh(true);
    } catch { /* No connection for a moment: the next minute asks again. */ }
  }

  private refresh(background = false): void {
    if (this.destroyed || this.cases.loading) return;
    this.background = background;
    this.asked = Date.now();
    this.read = -1;
    this.drawn = ""; // also reads the emails again when the cases themselves didn't change
    this.cases.refresh();
  }

  // ---------- Filters ----------

  private applyFilter(): void {
    this.showFilter();
    const conditions: ComponentFramework.PropertyHelper.DataSetApi.ConditionExpression[] = [];
    if (kept.filter === "unread") conditions.push({ attributeName: "ofs_unreademail", conditionOperator: EQUAL, value: "1" });
    if (kept.filter === "mine") conditions.push({ attributeName: "ownerid", conditionOperator: MINE as typeof EQUAL, value: "" });
    if (kept.filter === "unassigned") conditions.push({ attributeName: "owneridtype", conditionOperator: EQUAL, value: TEAM });
    if (kept.queue) conditions.push({ attributeName: "ofs_queue", conditionOperator: EQUAL, value: kept.queue });
    if (conditions.length) this.cases.filtering.setFilter({ conditions, filterOperator: 0 });
    else this.cases.filtering.clearFilter();
    this.unread.clear();
    this.pages = 1;
    this.choose("", false);
    this.refresh();
  }

  private showFilter(): void {
    for (const [filter, b] of this.filters) b.setAttribute("aria-pressed", String(filter === kept.filter));
  }

  // ---------- The list ----------

  private note(message: string, problem = false): void {
    this.list.textContent = "";
    this.items.clear();
    const note = el("div", `ofs-em-listnote${problem ? " ofs-em-problem" : ""}`, message);
    if (problem) note.setAttribute("role", "alert");
    this.list.appendChild(note);
  }

  private draw(): void {
    if (!this.rows.length) {
      this.note({ all: "No cases with email.", unread: "Nothing unread.", mine: "No cases of yours with email.", unassigned: "Every case has been taken." }[kept.filter]);
      if (this.chosen) this.choose("", false);
      return;
    }
    const focus = this.focused();
    const lines = this.rows.map((row): [string, Line] => {
      const shows = this.shows(row), there = this.items.get(row.id);
      return [row.id, there?.shows === shows ? there : this.item(row, shows)];
    });
    this.items.clear();
    for (const [id, line] of lines) this.items.set(id, line);
    const wanted: Element[] = lines.map(([, line]) => line.button);
    if (this.cases.paging.hasNextPage) wanted.push(this.more);
    this.more.disabled = false;
    // Only what is new, gone or in another place is touched, so nothing else on the page moves or blinks.
    for (const old of Array.from(this.list.children)) if (!wanted.includes(old)) old.remove();
    let at = this.list.firstElementChild;
    for (const line of wanted) {
      if (line === at) at = at.nextElementSibling;
      else this.list.insertBefore(line, at);
    }
    const focused = focus ? this.items.get(focus)?.button : undefined;
    if (focused && focused !== document.activeElement) focused.focus({ preventScroll: true });
    this.firstLines();
  }

  private shows(row: CaseRow): string {
    const email = this.emails.get(row.id);
    return JSON.stringify([row, listDate(this.context, row.when), this.answered.has(row.id), email ? [email.id, email.modified, partyName(senderOf(email)), hasFiles(email)] : null]);
  }

  private item(row: CaseRow, shows: string): Line {
    const email = this.emails.get(row.id);
    const b = el("button", "ofs-em-item");
    b.type = "button";
    b.classList.toggle("ofs-ci-unread", row.unread);
    b.setAttribute("aria-current", String(row.id === this.chosen));
    const top = el("div", "ofs-em-row");
    top.appendChild(el("span", "ofs-em-name", (email && partyName(senderOf(email))) || row.customer || "(unknown sender)"));
    if (this.answered.has(row.id)) {
      const mark = el("span");
      mark.title = "Answered";
      const arrow = icon("reply");
      arrow.removeAttribute("aria-hidden");
      arrow.setAttribute("role", "img");
      arrow.setAttribute("aria-label", "Answered");
      mark.appendChild(arrow);
      mark.style.display = "inline-flex";
      top.appendChild(mark);
    }
    if (email && hasFiles(email)) top.appendChild(paperclip());
    top.appendChild(el("span", "ofs-em-time", listDate(this.context, row.when)));
    b.appendChild(top);
    b.appendChild(el("div", "ofs-ci-case", row.title));
    const first = el("div", "ofs-em-first", "\u00a0");
    b.appendChild(first);
    const facts = el("div", "ofs-ci-facts");
    facts.appendChild(el("span", undefined, row.number));
    if (row.closed) facts.appendChild(el("span", "ofs-ci-chip ofs-ci-closed", "Closed"));
    facts.appendChild(row.unassigned ? el("span", "ofs-ci-chip", "Unassigned") : el("span", "ofs-ci-owner", `· ${row.owner}`));
    b.appendChild(facts);
    if (row.unread) b.setAttribute("aria-label", `Unread. ${row.title}. ${row.number}`);
    b.addEventListener("click", () => this.choose(row.id, true));
    return { button: b, first, shows };
  }

  /** The first words of each email, as its text is read. */
  private firstLines(): void {
    for (const row of this.rows) {
      const first = this.items.get(row.id)?.first, email = this.emails.get(row.id);
      if (!first || !email || first.dataset.done) continue;
      void this.data.textOf(email).then((html) => {
        first.dataset.done = "1";
        first.textContent = snippet(html) || (email.files.some((f) => f.inText) ? "Picture" : "(no text)");
        return undefined;
      }).catch(() => undefined);
    }
  }

  private focused(): string {
    for (const [id, item] of this.items) if (item.button === document.activeElement) return id;
    return "";
  }

  private arrows(e: KeyboardEvent): void {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = [...this.items.values()].map((i) => i.button);
    const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  }

  // ---------- The chosen case ----------

  private choose(id: string, byUser: boolean): void {
    if (id !== this.chosen) this.changedHere = "";
    this.chosen = id;
    for (const [other, item] of this.items) item.button.setAttribute("aria-current", String(other === id));
    // The commands above the list, such as Assign and Deactivate, work on the chosen case.
    this.cases.setSelectedRecordIds(id ? this.cases.sortedRecordIds.filter((x) => cleanId(x) === id) : []);
    this.root.classList.toggle("ofs-em-reading", !!id && (byUser || this.root.classList.contains("ofs-em-reading")));
    this.showChosen(true);
    const row = this.rows.find((r) => r.id === id);
    if (byUser && row?.unread) void this.setUnread(row, false);
  }

  /** The right side: the chosen case's facts when they changed, and its newest received email when asked. */
  private showChosen(again: boolean): void {
    const row = this.rows.find((r) => r.id === this.chosen);
    this.head.hidden = !row;
    if (!row) {
      this.head.textContent = "";
      this.shownFacts = "";
      if (this.chosen || again) this.view.show(null, "Choose a case to read its newest email.");
      this.shownEmail = "";
      if (this.chosen) { this.chosen = ""; this.root.classList.remove("ofs-em-reading"); }
      return;
    }
    const facts = JSON.stringify(row);
    if (facts !== this.shownFacts) { this.shownFacts = facts; this.drawFacts(row); }
    if (!again) return;
    const email = this.emails.get(row.id) ?? null;
    this.shownEmail = email?.id ?? "";
    this.view.show(email, "The case has no received email any more.");
  }

  private drawFacts(row: CaseRow): void {
    this.head.textContent = "";
    const line = el("div", "ofs-ci-headrow");
    const title = el("button", "ofs-ci-title", row.title);
    title.type = "button";
    title.title = "Open the case";
    title.addEventListener("click", () => this.open(row));
    line.appendChild(title);
    line.appendChild(button("ofs-em-button", "Open the case", "open", () => this.open(row), "Open Case"));
    if (!row.mine && !row.closed) line.appendChild(button("ofs-em-button", "Make me the owner of the case", "person", () => void this.take(row), "Assign to Me"));
    line.appendChild(row.unread
      ? button("ofs-em-button", "Mark the case as read, for everyone", "mail", () => void this.setUnread(row, false), "Mark as Read")
      : button("ofs-em-button", "Mark the case as unread, for everyone", "unread", () => void this.setUnread(row, true), "Mark as Unread"));
    this.head.appendChild(line);
    const about = el("div", "ofs-ci-about");
    for (const [label, value] of [["Case", row.number], ["Customer", row.customer], ["Status", row.status], ["Priority", row.priority], ["Queue", row.queue], ["Owner", row.owner]]) {
      if (!value) continue;
      const fact = el("span");
      fact.appendChild(el("b", undefined, label));
      fact.appendChild(document.createTextNode(value));
      about.appendChild(fact);
    }
    this.head.appendChild(about);
  }

  private back(): void {
    const id = this.chosen;
    this.root.classList.remove("ofs-em-reading");
    this.items.get(id)?.button.focus();
  }

  private open(row: CaseRow): void {
    void this.context.navigation.openForm({ entityName: "ofs_case", entityId: row.id });
  }

  /** Read and unread are the case's own, so everyone sees the same. The list keeps the case until it is read again. */
  private async setUnread(row: CaseRow, value: boolean): Promise<void> {
    await this.change(row, { ofs_unreademail: value }, (now) => {
      now.unread = value;
      this.unread.set(now.id, { value, when: now.when });
    });
  }

  private async take(row: CaseRow): Promise<void> {
    await this.change(row, { "ownerid@odata.bind": `/systemusers(${this.me})` }, (now) => {
      now.mine = true;
      now.unassigned = false;
      now.owner = this.context.userSettings.userName;
    });
  }

  private async change(row: CaseRow, values: ComponentFramework.WebApi.Entity, done: (now: CaseRow) => void): Promise<void> {
    try {
      await this.context.webAPI.updateRecord("ofs_case", row.id, values);
      done(this.rows.find((r) => r.id === row.id) ?? row); // the rows may have been read again since the button was drawn
      if (this.chosen === row.id) this.changedHere = row.id;
      if (this.items.has(row.id)) this.draw();
      if (this.chosen === row.id) this.showChosen(false);
    } catch (error) {
      await this.context.navigation.openAlertDialog({ text: `The case could not be changed. ${messageOf(error)}`.trim() });
    }
  }

  private get me(): string { return cleanId(this.context.userSettings.userId); }
}

/** A lookup value of the data set: its id is an object or a text, its table "etn" or "entityType", by host. */
const idOf = (r: Reference | null): string => { const id = r?.id as unknown as { guid?: string } | string | undefined; return typeof id === "string" ? id : id?.guid ?? ""; };
const tableOf = (r: Reference | null): string => (r as { etn?: string; entityType?: string } | null)?.etn ?? (r as { entityType?: string } | null)?.entityType ?? "";
