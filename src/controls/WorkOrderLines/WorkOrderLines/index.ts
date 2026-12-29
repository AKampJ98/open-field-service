// Open Field Service · Work Order Lines (D49, D55): a work order's service tasks, products and services as lists the
// technician works in without opening each record. It replaces the subgrids on the booking's Tasks, Products and
// Services tab and the Technician work order form, in both apps.
// - Lines set to tasks, products or services shows that one list; All shows the three below each other.
// - With All, a work order with several incidents shows its lines under their asset instead (BL08.15): one card per
//   asset with its progress, one card open at a time. An incident is marked resolved on its card (BL03.17).
// Rows are read and written through the Web API, so everything works offline in the mobile app (D26).

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { cleanId, el, messageOf } from "../../shared/dom";
import { assetLine, type Asset } from "../../shared/assets";
import { announceIncidents, loadAssets, loadIncidents, onIncidentsChanged, type Incident } from "../../shared/assetdata";
import { LOOSE, belongs, cardResolved, cardText, count, firstOpen, overview, planCards, usesCards, type Card } from "../../shared/linecards";
import { LineList, type Kind, type Owner, type Target } from "./lineList";
import { fit, icon, progressBar } from "./ui";

const KINDS: Kind[] = ["tasks", "products", "services"];
const WRITE = 3;
/** How long the background copy of an incident type's lines gets before the lists are read again (BL03.5). */
const COPY_MS = 8000;

export class WorkOrderLines implements ComponentFramework.StandardControl<IInputs, IOutputs>, Owner {
  public context!: ComponentFramework.Context<IInputs>;
  public workOrderId = "";
  public bookingId = "";
  private root!: HTMLDivElement;
  private lists: LineList[] = [];
  /** Whether lines are shown under their asset when there are several incidents. */
  private byCard = false;
  private incidents: Incident[] = [];
  private assets = new Map<string, Asset>();
  private incidentsMessage = "";
  private mayResolve = false;
  /** The open card; "" when all are folded, undefined until cards are drawn for the first time. */
  private open: string | undefined;
  private refreshers: (() => void)[] = [];
  private loaded = false;
  private loadToken = 0;
  private reloadTimer: number | undefined;
  private copyTimer: number | undefined;
  private stopListening: () => void = () => undefined;
  /** Text boxes get their height when the list gets its width: when its tab is opened, or the phone is turned. */
  private readonly sizes = new ResizeObserver(() => {
    if (this.width === this.root.clientWidth) return;
    this.width = this.root.clientWidth;
    this.root.querySelectorAll("textarea").forEach(fit);
  });
  private width = 0;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    const kind = context.parameters.kind.raw, column = (p: ComponentFramework.PropertyTypes.StringProperty): string => (p.raw ?? "").trim().toLowerCase();
    this.byCard = kind === "all";
    const columns: Record<Kind, string> = { tasks: column(context.parameters.editColumn), products: column(context.parameters.productColumn), services: column(context.parameters.serviceColumn) };
    this.lists = this.byCard ? KINDS.map((k) => new LineList(this, k, columns[k]))
      : [new LineList(this, KINDS.includes(kind as Kind) ? kind as Kind : "tasks", columns.tasks)];
    this.root = el("div", "ofs-wol-root");
    container.appendChild(this.root);
    this.findRecords();
    this.sizes.observe(this.root);
    if (this.byCard) {
      this.stopListening = onIncidentsChanged(this, () => this.workOrderId, (lines) => {
        this.scheduleReload();
        window.clearTimeout(this.copyTimer);
        if (lines) this.copyTimer = window.setTimeout(() => this.scheduleReload(), COPY_MS);
      });
    }
    this.draw();
    void Promise.all([...this.lists.map((l) => l.loadEditMeta()), this.readRights()]).then(() => this.reload());
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    // The work order was saved for the first time, or the subgrid was refreshed, for example after a record was saved elsewhere on the form.
    const had = this.workOrderId;
    this.findRecords();
    if (this.loaded && (this.workOrderId !== had || context.updatedProperties.includes("lines"))) this.scheduleReload();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    window.clearTimeout(this.reloadTimer);
    window.clearTimeout(this.copyTimer);
    this.sizes.disconnect();
    this.loadToken++;
    this.stopListening();
    this.lists.forEach((l) => l.dispose());
  }

  // ---- Reading ----

  public get readOnly(): boolean { return this.context.mode.isControlDisabled || !this.workOrderId; }

  private findRecords(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = (this.context.mode as any).contextInfo;
    this.workOrderId = info?.entityTypeName === "ofs_workorder" ? cleanId(info.entityId) : "";
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const entity = (window as any).Xrm?.Page?.data?.entity;
      if (entity?.getEntityName?.() === "ofs_bookableresourcebooking") this.bookingId = cleanId(entity.getId());
    } catch { /* not on a booking */ }
  }

  /** Whether the user's role lets them mark an incident resolved; the server has the last word. */
  private async readRights(): Promise<void> {
    if (!this.byCard) return;
    try {
      await this.context.utils.getEntityMetadata("ofs_workorderincident");
      this.mayResolve = this.context.utils.hasEntityPrivilege("ofs_workorderincident", WRITE as never, 0 as never);
    } catch { /* not offered */ }
  }

  private scheduleReload(): void {
    window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      // Someone is typing in the list: their text is saved when they leave the field, so read again after that.
      if (this.typing()) this.scheduleReload(); else void this.reload();
    }, 250);
  }

  private typing(): HTMLElement | null {
    const active = document.activeElement;
    return active instanceof HTMLElement && this.root.contains(active) && active.matches("input:not([type=checkbox]), textarea") ? active : null;
  }

  public async reload(): Promise<void> {
    const token = ++this.loadToken;
    if (this.workOrderId) {
      const [read] = await Promise.all([Promise.all(this.lists.map((l) => l.read())), this.byCard ? this.readIncidents(token) : undefined]);
      if (token !== this.loadToken) return;
      this.lists.forEach((l, i) => Object.assign(l, read[i]));
      if (usesCards(this.incidents)) await this.readAssets();
      if (token !== this.loadToken) return;
    }
    this.loaded = true;
    this.draw();
  }

  private async readIncidents(token: number): Promise<void> {
    try {
      const rows = await loadIncidents(this.context.webAPI, this.workOrderId);
      if (token === this.loadToken) { this.incidents = rows; this.incidentsMessage = ""; }
    } catch (e) {
      if (token === this.loadToken) { this.incidents = []; this.incidentsMessage = `Couldn't load the incidents, so the lines aren't shown by asset. ${messageOf(e)}`; }
    }
  }

  private async readAssets(): Promise<void> {
    const ids = [...this.incidents, ...this.lists.flatMap((l) => l.lines)].map((r) => r.assetId).filter(Boolean);
    try { this.assets = await loadAssets(this.context.webAPI, ids); } catch { /* an asset without its name is still its own card */ }
  }

  // ---- Drawing ----

  private draw(): void {
    // A phone can leave the cursor in a field when a button is tapped: leaving the field saves what was typed.
    this.typing()?.blur();
    this.refreshers = [];
    this.lists.forEach((l) => l.clear());
    if (this.loaded && this.byCard && usesCards(this.incidents)) { this.root.replaceChildren(this.cards()); return; }
    const panels = this.lists.map((l) => l.panel(this.loaded));
    this.root.replaceChildren(...(this.incidentsMessage ? [this.alert(this.incidentsMessage)] : []), ...panels);
  }

  /** A line was ticked: only the counts and bars change, so the lists keep their place. */
  public progress(): void { this.refreshers.forEach((run) => run()); }

  private alert(words: string): HTMLElement {
    const a = el("div", `ofs-wol-alert${words ? " ofs-wol-alert-on" : ""}`, words);
    a.setAttribute("role", "alert");
    return a;
  }

  private assetName(id: string): string { return this.assets.get(id)?.name || "Unknown asset"; }
  private typeName(i: Incident): string { return i.typeName || i.name || "Incident"; }

  private cards(): HTMLElement {
    const cards = planCards(this.incidents, this.lists.flatMap((l) => l.lines));
    if (this.open === undefined) this.open = firstOpen(cards);
    const box = el("div", "ofs-wol ofs-wol-cards"), head = el("div", "ofs-wol-head"), titles = el("div", "ofs-wol-titles"), bar = el("div", "ofs-wol-bar"), list = el("div", "ofs-wol-list");
    const title = el("div", "ofs-wol-title"), text = el("div", "ofs-wol-count");
    titles.append(title, text);
    head.append(titles, bar);
    const refresh = (): void => {
      const o = overview(cards);
      title.textContent = o.title;
      text.textContent = o.text;
      bar.replaceChildren(progressBar(o.done, o.total, "Resolved"));
    };
    refresh();
    this.refreshers.push(refresh);
    box.append(head, ...this.lists.filter((l) => l.message).map((l) => this.alert(l.message)), list);
    for (const card of cards) {
      const empty = !card.incidents.length && !this.lists.some((l) => this.linesOf(l, card).length);
      if (!empty || !this.readOnly) list.append(this.card(card, cards.some((c) => c.assetId)));
    }
    return box;
  }

  private linesOf(list: LineList, card: Card<Incident>, incidentId?: string): LineList["lines"] {
    const places = incidentId === undefined ? [...card.incidents.map((i) => i.id), ""] : [incidentId];
    return list.lines.filter((l) => places.some((p) => belongs(l, card, p, this.incidents)));
  }

  /** An asset with its progress; tapping it shows its lines and folds the card that was open. */
  private card(card: Card<Incident>, hasAssets: boolean): HTMLElement {
    const asset = this.assets.get(card.assetId), open = this.open === card.key;
    const box = el("div", `ofs-wol-card${open ? " ofs-wol-card-open" : ""}`), heading = el("div");
    const head = el("button", "ofs-wol-card-head"), state = el("span", "ofs-wol-card-state"), words = el("span", "ofs-wol-card-text"), names = el("span", "ofs-wol-card-names");
    head.type = "button";
    head.dataset.card = card.key;
    head.setAttribute("aria-expanded", String(open));
    heading.setAttribute("role", "heading");
    heading.setAttribute("aria-level", "3");
    const name = card.assetId ? this.assetName(card.assetId) : card.incidents.length ? this.typeName(card.incidents[0]) : hasAssets ? "Without an asset" : "Other lines";
    names.append(el("span", "ofs-wol-name", name));
    if (asset?.tag) names.append(el("span", "ofs-wol-tag", asset.tag));
    words.append(names);
    const where = asset ? assetLine({ ...asset, tag: "" }) : card.incidents.length ? ["No asset", card.incidents[0].location].filter(Boolean).join(" · ") : "";
    if (where) words.append(el("span", "ofs-wol-card-meta", where));
    const text = el("span", "ofs-wol-card-meta"), bar = el("span", "ofs-wol-bar");
    words.append(text, bar);
    head.append(state, words, icon("down", "ofs-wol-icon ofs-wol-card-chevron"));
    heading.append(head);
    box.append(heading);
    const refresh = (): void => {
      const [tasks, ...others] = this.lists.map((l) => count(this.linesOf(l, card)));
      const used = others.reduce((s, c) => ({ done: s.done + c.done, total: s.total + c.total }), { done: 0, total: 0 });
      const resolved = cardResolved(card), shown = tasks.total ? tasks : used;
      text.textContent = cardText(tasks, used, card.incidents) || (card.key === LOOSE ? "For the whole job" : "No lines yet");
      bar.replaceChildren(...(shown.total ? [progressBar(shown.done, shown.total, `${name}: ${tasks.total ? "tasks done" : "lines used"}`)] : []));
      box.classList.toggle("ofs-wol-card-resolved", resolved);
      state.replaceChildren(icon(resolved ? "check" : card.assetId ? "asset" : "job", resolved ? "ofs-wol-tick-mark" : "ofs-wol-icon"));
    };
    refresh();
    this.refreshers.push(refresh);
    head.addEventListener("click", () => this.toggleCard(card.key, head));
    if (open) box.append(this.cardBody(card, asset ? [name, asset.tag].filter(Boolean).join(" ") : name));
    return box;
  }

  private cardBody(card: Card<Incident>, label: string): HTMLElement {
    const body = el("div", "ofs-wol-card-body");
    for (const i of card.incidents) {
      const part = el("div", "ofs-wol-incident"), type = this.typeName(i);
      // An incident without an asset has its type as the card's name.
      if (card.assetId) part.append(el("div", "ofs-wol-incident-name", type));
      if (i.description) part.append(el("div", "ofs-wol-incident-text", i.description));
      part.append(...this.parts(card, i.id, { incidentId: i.id, assetId: card.assetId, label: card.incidents.length > 1 ? `${type}, ${label}` : label }));
      part.append(this.resolveButton(i, `${type}, ${label}`));
      body.append(part);
    }
    // Lines on the asset, or on the whole job, that no incident brought.
    if (!card.incidents.length || this.lists.some((l) => this.linesOf(l, card, "").length)) {
      const part = el("div", "ofs-wol-incident");
      if (card.incidents.length) part.append(el("div", "ofs-wol-incident-name", "Other lines"));
      part.append(...this.parts(card, "", { incidentId: "", assetId: card.assetId, label: card.key === LOOSE ? "the whole job" : label }, !card.incidents.length));
      body.append(part);
    }
    return body;
  }

  private parts(card: Card<Incident>, incidentId: string, target: Target, canAdd = true): HTMLElement[] {
    const parts = this.lists.map((l) => ({ list: l, lines: this.linesOf(l, card, incidentId) }));
    return parts.filter((p) => p.lines.length || (canAdd && !this.readOnly)).map((p) => p.list.part(p.lines, target, canAdd));
  }

  private toggleCard(key: string, head: HTMLElement): void {
    const top = head.getBoundingClientRect().top;
    this.open = this.open === key ? "" : key;
    this.draw();
    const now = Array.from(this.root.querySelectorAll<HTMLElement>(".ofs-wol-card-head")).find((h) => h.dataset.card === key);
    if (!now) return;
    now.focus({ preventScroll: true });
    // Folding a card above moves this one: scroll along, so it stays under the finger.
    let scroller = this.root.parentElement;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(window.getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    if (scroller) scroller.scrollTop += now.getBoundingClientRect().top - top;
  }

  // ---- Resolved ----

  private resolveButton(i: Incident, label: string): HTMLElement {
    const box = el("div", "ofs-wol-resolve"), problem = this.alert("");
    if (this.readOnly || !this.mayResolve) {
      if (i.resolved) box.append(el("span", "ofs-wol-chip ofs-wol-chip-used", "Resolved"));
      return box;
    }
    const b = el("button", "ofs-wol-btn ofs-wol-btn-resolve"), words = el("span");
    b.type = "button";
    b.append(icon("check"), words);
    const show = (): void => {
      words.textContent = i.resolved ? "Resolved, tap to undo" : "Mark as resolved";
      b.setAttribute("aria-label", `${words.textContent}: ${label}`);
      b.classList.toggle("ofs-wol-btn-resolved", i.resolved);
    };
    const save = async (): Promise<void> => {
      const on = !i.resolved;
      const set = (value: boolean): void => { i.resolved = value; show(); this.progress(); };
      problem.classList.remove("ofs-wol-alert-on");
      b.disabled = true;
      set(on);
      try {
        await this.context.webAPI.updateRecord("ofs_workorderincident", i.id, { ofs_incidentresolved: on });
        announceIncidents(this.workOrderId, this);
      } catch (e) {
        set(!on);
        problem.textContent = `Couldn't save. ${messageOf(e)}`;
        problem.classList.add("ofs-wol-alert-on");
      }
      b.disabled = false;
    };
    b.addEventListener("click", () => void save());
    show();
    box.append(problem, b);
    return box;
  }
}
